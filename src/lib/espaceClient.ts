/**
 * Le chemin d'accès unique de l'espace d'un particulier.
 *
 * Un compte voit les lavages qu'il a réservés, et ceux dont la fiche client
 * porte SON adresse e-mail — adresse qu'il a prouvée en ouvrant son compte,
 * et à laquelle confirmations et factures ont déjà été envoyées. Le téléphone
 * n'ouvre rien : personne ne l'a vérifié.
 */
import { fermerDemande } from "@/lib/delaiReponse";
import { abandonnerReservation, creerSessionPaiementSolde, paiementEnLigneActif, relireAcompte, soldeDu } from "@/lib/paiement";
import { etapesDuRdv } from "@/lib/mobile";
import { appliquerActionWorkflow } from "@/lib/workflow";
import { chiffresTelephone } from "@/lib/clients";
import { db, versRdv, type Tx } from "@/lib/db";
import { titrePrestation } from "@/lib/prestationsPubliques";
import { listerRendezVousAvecRelations, rendezVousAvecRelations, type RdvComplet } from "@/lib/queries";
import { ENTREPRISE } from "@/lib/entreprise";
import { noterPrestation } from "@/lib/noteClient";
import { getSession } from "@/lib/session";
import { trajetEnCours } from "@/lib/suiviTrajet";
import { libellePhoto, type PhotoPrestation, type Utilisateur } from "@/lib/types";

export type CompteClient = Utilisateur & { prenom: string; nom: string; telephone: string };

/** Le particulier connecté, relu en base, ou null. */
export async function compteClient(): Promise<CompteClient | null> {
  const session = await getSession();
  if (session?.role !== "CLIENT") return null;
  const compte = await db.utilisateur.findFirst({ where: { id: session.sub, role: "CLIENT", actif: true } });
  return compte?.prenom && compte.nom && compte.telephone ? (compte as CompteClient) : null;
}

async function fichesDeLAdresse(email: string, tx: Tx = db) {
  // « insensitive » passe par ILIKE, où « _ » vaut n'importe quel caractère :
  // l'égalité exacte est donc refaite ici.
  const proches = await tx.client.findMany({
    where: { email: { contains: email.split("@")[1], mode: "insensitive" }, entreprise: null },
    select: { id: true, email: true, telephone: true, compte: { select: { id: true } } },
    orderBy: { createdAt: "asc" },
  });
  return proches.filter((c) => c.email?.trim().toLowerCase() === email);
}

async function perimetre(compte: CompteClient) {
  const fiches = await fichesDeLAdresse(compte.email);
  return { entrepriseId: null, OR: [{ reserveParId: compte.id }, { clientId: { in: fiches.map((f) => f.id) } }] };
}

/**
 * La fiche sur laquelle ce compte réserve : la sienne, sinon une fiche qui
 * porte déjà son adresse et son téléphone, sinon une nouvelle.
 */
export async function ficheDuCompte(compte: CompteClient, tx: Tx = db): Promise<{ id: string }> {
  const actuel = await tx.utilisateur.findUniqueOrThrow({ where: { id: compte.id }, select: { clientId: true } });
  if (actuel.clientId) return { id: actuel.clientId };
  const numero = chiffresTelephone(compte.telephone);
  const connue = (await fichesDeLAdresse(compte.email, tx)).find((f) => !f.compte && chiffresTelephone(f.telephone) === numero);
  const fiche =
    connue ??
    (await tx.client.create({
      data: { prenom: compte.prenom, nom: compte.nom, telephone: compte.telephone, email: compte.email },
      select: { id: true },
    }));
  await tx.utilisateur.update({ where: { id: compte.id }, data: { clientId: fiche.id } });
  return { id: fiche.id };
}

/** Une réservation jamais payée n'est pas un lavage : elle quitte l'historique. */
const jamaisAboutie = (r: RdvComplet) => r.statut === "ANNULE" && r.acompteStatut === "EN_ATTENTE_PAIEMENT";

function ligne(r: RdvComplet) {
  return {
    id: r.id,
    dateHeure: r.dateHeure,
    dureeMinutes: r.dureeMinutes,
    statut: r.statut,
    packId: r.packId,
    prestation: titrePrestation(r.packId, r.pack.nom),
    vehicule: [r.vehicule.marque, r.vehicule.modele].filter(Boolean).join(" ") || null,
    categorie: r.categorieVehicule,
    ville: r.adresse.ville,
    prixTotal: r.prixTotal,
    acompteAPayer: r.acompteStatut === "EN_ATTENTE_PAIEMENT" && r.statut !== "ANNULE",
    // La demande est partie : elle attend qu'un laveur l'accepte.
    reponseAvant: r.acompteStatut === "AUTORISE" && r.statut === "EN_ATTENTE" ? r.reponseAvant : null,
  };
}

const photos = (r: RdvComplet, etape: "avant" | "apres", liste: PhotoPrestation[]) =>
  liste
    .filter((p) => p.chemin)
    .map((p, rang) => ({
      libelle: libellePhoto(p, rang),
      chemin: `/api/photos/${r.id}/${etape}/${p.cle}?token=${encodeURIComponent(r.suiviToken)}`,
    }));

const EN_COURS = ["EN_ROUTE", "ARRIVE", "CONTROLE", "PHOTOS_AVANT", "LAVAGE", "PHOTOS_APRES", "PAIEMENT", "EN_COURS"];

function detail(r: RdvComplet) {
  return {
    ...ligne(r),
    options: r.options.map((o) => (o.quantite > 1 ? `${o.option.nom} × ${o.quantite}` : o.option.nom)),
    immatriculation: r.vehicule.immatriculation,
    adresse: { adresse: r.adresse.adresse, codePostal: r.adresse.codePostal, ville: r.adresse.ville },
    operateur: r.operateur?.prenom ?? null,
    acompte: r.acompte,
    acompteRendu: r.acompteStatut === "LIBERE" && r.statut === "ANNULE",
    acompteRegle: r.acompteStatut === "PAYE" ? r.acompte : 0,
    fraisDeplacement: r.fraisDeplacement,
    resteAPayer: r.paiementConfirmeAt || r.statut === "ANNULE" ? 0 : soldeDu(r),
    numeroFacture: r.numeroFacture,
    // Le jeton de suivi est celui du client : il le reçoit déjà par SMS.
    facture: r.numeroFacture ? `/suivi/${r.suiviToken}/facture/pdf` : null,
    suivi: EN_COURS.includes(r.statut) ? `/suivi/${r.suiviToken}` : null,
    note: r.noteClient ?? null,
    // Proposé quelle que soit la note : trier les avis est interdit par Google.
    avisGoogle: ENTREPRISE.avisGoogle,
    photosAvant: photos(r, "avant", r.photosAvant),
    photosApres: photos(r, "apres", r.photosApres),
  };
}

/** L'accueil : ce qui vient, ce qui a été fait, et de quoi réserver de nouveau. */
export async function accueilClient(compte: CompteClient) {
  const rdvs = (await listerRendezVousAvecRelations(await perimetre(compte))).filter((r) => !jamaisAboutie(r));
  const finis = (r: RdvComplet) => r.statut === "TERMINE" || r.statut === "ANNULE";
  // Les plus récents d'abord ; mêmes adresses et véhicules réunis.
  const recents = [...rdvs].reverse();
  const uniques = <T>(liste: T[], cle: (v: T) => string) => [...new Map(liste.map((v) => [cle(v), v] as const).reverse()).values()].reverse();
  return {
    aVenir: rdvs.filter((r) => !finis(r)).map(ligne),
    historique: recents.filter(finis).map(ligne),
    adresses: uniques(
      recents.map((r) => ({ adresse: r.adresse.adresse, codePostal: r.adresse.codePostal, ville: r.adresse.ville })),
      (a) => `${a.adresse}|${a.ville}`.toLowerCase()
    ).slice(0, 5),
    vehicules: uniques(
      recents.map((r) => ({ categorie: r.categorieVehicule, marque: r.vehicule.marque, modele: r.vehicule.modele })),
      (v) => `${v.categorie}|${v.marque ?? ""}|${v.modele ?? ""}`.toLowerCase()
    ).slice(0, 5),
  };
}

async function rdvDuCompte(compte: CompteClient, id: string) {
  const trouve = await db.rendezVous.findFirst({ where: { AND: [{ id }, await perimetre(compte)] } });
  return trouve ? versRdv(trouve) : null;
}

/** Le détail d'un lavage ; un acompte en attente est d'abord relu chez Stripe. */
export async function detailClient(compte: CompteClient, id: string) {
  const rdv = await rdvDuCompte(compte, id);
  if (!rdv) return null;
  if (rdv.acompteStatut === "EN_ATTENTE_PAIEMENT") {
    await relireAcompte(rdv).catch((e) => console.error("Stripe : acompte non relu", rdv.id, e));
  }
  const [complet, sms] = await Promise.all([
    rendezVousAvecRelations(id),
    db.sms.count({ where: { rendezVousId: id, motif: "CONFIRMATION_RDV", statut: "ENVOYE" } }),
  ]);
  return complet && { ...detail(complet), confirmeParSms: sms > 0 };
}

/**
 * Le direct : où est l'opérateur, et où en est le lavage. La position ne sort
 * que pendant le trajet ; à l'arrivée, elle disparaît de la réponse.
 */
export async function suiviClient(compte: CompteClient, id: string) {
  const rdv = await rdvDuCompte(compte, id);
  const r = rdv && (await rendezVousAvecRelations(id));
  if (!r) return null;
  const { latitude, longitude, adresse, ville } = r.adresse;
  const [messages, note] = await Promise.all([
    db.messagePrestation.findMany({ where: { rendezVousId: r.id }, orderBy: { createdAt: "asc" }, select: { id: true, texte: true, createdAt: true } }),
    noteOperateur(r.operateurId),
  ]);
  return {
    id: r.id,
    statut: r.statut,
    dateHeure: r.dateHeure,
    dureeMinutes: r.dureeMinutes,
    prestation: titrePrestation(r.packId, r.pack.nom),
    operateur: r.operateur?.prenom ?? null,
    destination: { adresse: `${adresse}, ${ville}`, latitude, longitude },
    trajet: await trajetEnCours(r, r.adresse),
    departA: r.routeDemarreeAt ?? null,
    lavageA: r.lavageDemarreAt ?? null,
    noteOperateur: note,
    degats: r.degatsConstates,
    controleSigneA: r.signatureControleAt ?? null,
    finSigneeA: r.signatureFinAt ?? null,
    etapes: etapesDuRdv(r).map((libelle) => ({ libelle, faite: r.etapesFaites.includes(libelle) })),
    messages,
    photosAvant: photos(r, "avant", r.photosAvant),
    photosApres: photos(r, "apres", r.photosApres),
    prixTotal: r.prixTotal,
    acompteRegle: r.acompteStatut === "PAYE" ? r.acompte : 0,
    resteAPayer: r.paiementConfirmeAt || r.statut === "ANNULE" ? 0 : soldeDu(r),
    payeA: r.paiementConfirmeAt ?? null,
    modePaiement: r.modePaiement ?? null,
    paiementEnLigne: paiementEnLigneActif(),
    numeroFacture: r.numeroFacture ?? null,
    note: r.noteClient ?? null,
    avisGoogle: ENTREPRISE.avisGoogle,
  };
}

const NOTES_MINIMUM = 3;
/** La moyenne des vraies notes reçues ; rien tant qu'il y en a trop peu pour la dire. */
async function noteOperateur(operateurId: string | null | undefined) {
  if (!operateurId) return null;
  const { _avg, _count } = await db.rendezVous.aggregate({ where: { operateurId, noteClient: { not: null } }, _avg: { noteClient: true }, _count: true });
  return _count >= NOTES_MINIMUM && _avg.noteClient != null ? Math.round(_avg.noteClient * 10) / 10 : null;
}

/**
 * Le client règle lui-même son solde. Le dossier passe en « lien envoyé » :
 * l'opérateur le voit, et ne l'encaisse pas une seconde fois.
 */
export async function payerSolde(compte: CompteClient, id: string, origine: string): Promise<{ url: string } | { status: number; error: string }> {
  const rdv = await rdvDuCompte(compte, id);
  if (!rdv) return { status: 404, error: "Réservation introuvable" };
  if (rdv.statut !== "PAIEMENT" || soldeDu(rdv) <= 0) return { status: 409, error: "Rien n'est à régler pour le moment." };
  if (!paiementEnLigneActif()) return { status: 503, error: "Le paiement en ligne est indisponible. Réglez sur place avec votre opérateur." };
  const page = `${origine}/application/retour?rdv=${rdv.id}`;
  const session = await creerSessionPaiementSolde(rdv, origine, compte.email, {
    reussi: `${page}&etat=reussi&solde={CHECKOUT_SESSION_ID}`,
    annule: `${page}&etat=annule&solde=`,
  });
  if (!session.url) return { status: 502, error: "Le paiement sécurisé est momentanément indisponible." };
  if (rdv.modePaiement !== "CARTE") await appliquerActionWorkflow(rdv, { type: "CHOISIR_MODE_PAIEMENT", mode: "CARTE" });
  if (!rdv.lienPaiementEnvoyeAt) await appliquerActionWorkflow(rdv, { type: "ENVOYER_LIEN_PAIEMENT" });
  return { url: session.url };
}

export async function noterLavage(compte: CompteClient, id: string, note: unknown) {
  const rdv = await rdvDuCompte(compte, id);
  return rdv ? noterPrestation(rdv, note) : { ok: false as const, status: 404, error: "Réservation introuvable" };
}

export async function reprendrePaiement(compte: CompteClient, id: string) {
  const rdv = await rdvDuCompte(compte, id);
  return rdv && relireAcompte(rdv);
}

/** Annulation avant acceptation seulement : après, l'acompte relève des conditions de vente. */
export async function annulerAvantPaiement(compte: CompteClient, id: string): Promise<"ok" | "introuvable" | "impossible"> {
  const rdv = await rdvDuCompte(compte, id);
  if (!rdv) return "introuvable";
  if (rdv.acompteStatut === "AUTORISE") return (await fermerDemande(id, "Demande annulée par le client, acompte non débité.")) ? "ok" : "impossible";
  // L'attribution automatique confirme parfois le créneau avant le paiement.
  if (rdv.acompteStatut !== "EN_ATTENTE_PAIEMENT" || !["EN_ATTENTE", "CONFIRME"].includes(rdv.statut) || !paiementEnLigneActif()) return "impossible";
  return (await abandonnerReservation(rdv)) ? "ok" : "impossible";
}
