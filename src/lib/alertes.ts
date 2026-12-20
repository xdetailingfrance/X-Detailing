/**
 * Un lavage réservé en ligne, proposé aux laveurs de la zone.
 *
 * Le patron est prévenu en premier. S'il répond qu'il ne peut pas, ou s'il ne
 * répond pas, tous les autres sont prévenus d'un coup ; le premier qui
 * accepte l'emporte. Application fermée ou non, la notification arrive.
 *
 * Avant d'accepter, un laveur lit la ville, l'heure et la formule : ni le nom
 * du client, ni sa rue, ni son téléphone.
 */
import { after } from "next/server";
import { attribuerAutomatiquement, occupe, operateursAlertables } from "@/lib/attribution";
import { journaliser } from "@/lib/audit";
import { db, historiserRdv } from "@/lib/db";
import { emailDemandeLavage } from "@/lib/email";
import { haversineKm } from "@/lib/geo";
import { libelleDateHeure } from "@/lib/heure";
import { notifier } from "@/lib/notificationsPro";
import { annoncerReservation, contexte, direction, prevenirClientRdv, prevenirDirection, sansBloquer } from "@/lib/notificationsRdv";
import { titrePrestation } from "@/lib/prestationsPubliques";
import { rendezVousAvecRelations } from "@/lib/queries";
import { rattacherLicencie } from "@/lib/reseau";
import { changerStatut, notifierAffectation, trouverRendezVous } from "@/lib/rendezVous";
import type { RendezVous } from "@/lib/types";

/**
 * Avance laissée au patron. Sous cinq minutes : l'attente tient alors dans la
 * durée d'exécution d'une fonction, l'hébergement ne réveillant rien à la
 * minute près.
 */
export const AVANCE_MINUTES = 4;

const A_PRENDRE = { operateurId: null, statut: { in: ["EN_ATTENTE" as const, "CONFIRME" as const] } };
const lienDemande = (id: string) => `/operateur/demandes/${id}`;
type Laveur = Awaited<ReturnType<typeof operateursAlertables>>[number];

/** Le patron qui lave lui-même : le compte de direction, sinon l'exploitant sans licence. */
const trouverPatron = (laveurs: Laveur[]) =>
  laveurs.find((l) => l.utilisateur?.role === "OWNER") ?? laveurs.find((l) => !l.sousLicence) ?? null;

async function proposer(rdv: RendezVous, laveurs: Laveur[], rappel = false) {
  if (laveurs.length === 0) return;
  const c = await contexte(rdv);
  await notifier(laveurs.map((l) => l.utilisateur!.id), {
    type: "DEMANDE_LAVAGE",
    titre: rappel ? `Toujours à prendre : lavage à ${c.adresse.ville}` : `Un lavage a été demandé à ${c.adresse.ville}`,
    corps: `${libelleDateHeure(rdv.dateHeure)} · ${titrePrestation(c.pack.id, c.pack.nom).trim()}. Appuyez si vous voulez le prendre.`,
    lien: lienDemande(rdv.id),
  });
  for (const l of laveurs.filter((x) => x.utilisateur!._count.appareils === 0)) await sansBloquer(() => emailDemandeLavage(rdv, l));
}

const signalerSansPreneur = async (rdv: RendezVous) => {
  const c = await contexte(rdv);
  await prevenirDirection({
    type: "RDV_SANS_PRENEUR",
    titre: `Personne pour le lavage de ${c.adresse.ville}`,
    corps: `${libelleDateHeure(rdv.dateHeure)} · choisissez un opérateur ou appelez le client.`,
    lien: `/back-office/rendez-vous/${rdv.id}`,
  });
};

/** Propose le lavage. Rend les comptes prévenus ; vide si personne ne peut l'être. */
export async function lancerAlerte(rdv: RendezVous): Promise<string[]> {
  const laveurs = await operateursAlertables(rdv);
  if (laveurs.length === 0) return [];
  const patron = trouverPatron(laveurs);
  const attendre = patron !== null && laveurs.length > 1;
  const { count } = await db.alerteLavage.createMany({
    data: [{ rendezVousId: rdv.id, prioritaireId: patron?.id ?? null, elargirAt: new Date(Date.now() + AVANCE_MINUTES * 60000), elargieAt: attendre ? null : new Date() }],
    skipDuplicates: true,
  });
  if (count === 0) return [];
  const prevenus = attendre ? [patron] : laveurs;
  await proposer(rdv, prevenus);
  if (attendre) {
    try {
      after(async () => {
        await new Promise((r) => setTimeout(r, AVANCE_MINUTES * 60000));
        await elargirAlerte(rdv.id);
      });
    } catch {
      // Hors d'une requête (script, test) : elargirAlertesEchues prend le relais.
    }
  }
  return prevenus.map((l) => l.utilisateur!.id);
}

/** Prévient tous les autres. Une seule fois, et seulement si la place est libre. */
export async function elargirAlerte(rdvId: string) {
  const { count } = await db.alerteLavage.updateMany({ where: { rendezVousId: rdvId, elargieAt: null, rendezVous: A_PRENDRE }, data: { elargieAt: new Date() } });
  if (count === 0) return;
  await sansBloquer(async () => {
    const [rdv, alerte] = await Promise.all([trouverRendezVous(rdvId), db.alerteLavage.findUniqueOrThrow({ where: { rendezVousId: rdvId } })]);
    if (!rdv) return;
    const autres = (await operateursAlertables(rdv)).filter((l) => l.id !== alerte.prioritaireId && !alerte.refus.includes(l.id));
    if (autres.length) await proposer(rdv, autres);
    else if (alerte.prioritaireId && alerte.refus.includes(alerte.prioritaireId)) await signalerSansPreneur(rdv);
  });
}

/**
 * Filet : si l'attente a été coupée (redémarrage, mise en ligne), la première
 * ouverture de l'application par quiconque fait partir les alertes en retard.
 */
export async function elargirAlertesEchues() {
  const enRetard = await db.alerteLavage.findMany({ where: { elargieAt: null, elargirAt: { lte: new Date() }, rendezVous: { ...A_PRENDRE, dateHeure: { gt: new Date() } } }, select: { rendezVousId: true }, take: 20 });
  for (const a of enRetard) await elargirAlerte(a.rendezVousId);
}

/** Une demande prise ou fermée ne doit plus attendre dans la cloche. */
export const oublierPropositions = (rdvId: string, sauf?: string) =>
  db.notificationPro.deleteMany({ where: { type: "DEMANDE_LAVAGE", lien: lienDemande(rdvId), ...(sauf ? { utilisateurId: { not: sauf } } : {}) } });

/** Un seul rappel avant l'échéance, à ceux qui n'ont pas dit non. */
export async function relancerDemande(rdvId: string) {
  await elargirAlertesEchues();
  const { count } = await db.alerteLavage.updateMany({ where: { rendezVousId: rdvId, relanceeAt: null, rendezVous: A_PRENDRE }, data: { relanceeAt: new Date() } });
  if (count === 0) return;
  await sansBloquer(async () => {
    const [rdv, alerte] = await Promise.all([trouverRendezVous(rdvId), db.alerteLavage.findUniqueOrThrow({ where: { rendezVousId: rdvId } })]);
    if (!rdv) return;
    const libres = (await operateursAlertables(rdv)).filter((l) => !alerte.refus.includes(l.id));
    if (libres.length) await proposer(rdv, libres, true);
    await signalerSansPreneur(rdv);
  });
}

/** Chaque soir : les lavages des deux jours à venir que personne n'a pris. */
export async function relancerAlertes() {
  await elargirAlertesEchues();
  const restants = await db.rendezVous.findMany({
    where: { ...A_PRENDRE, alerte: { elargieAt: { not: null } }, dateHeure: { gt: new Date(), lt: new Date(Date.now() + 48 * 3600000) } },
    select: { id: true, alerte: { select: { refus: true } } },
  });
  for (const r of restants) {
    await sansBloquer(async () => {
      const rdv = await trouverRendezVous(r.id);
      if (!rdv) return;
      await proposer(rdv, (await operateursAlertables(rdv)).filter((l) => !r.alerte!.refus.includes(l.id)));
      await signalerSansPreneur(rdv);
    });
  }
}

/** Réservation devenue ferme : annoncée à son opérateur, ou proposée aux laveurs. */
export async function publierReservation(rdv: RendezVous) {
  let alertes: string[] = [];
  if (!rdv.operateurId) {
    await sansBloquer(async () => {
      alertes = await lancerAlerte(rdv);
    });
    // Les laveurs libres au moment de réserver ne le sont plus : le circuit
    // automatique reprend, plutôt que de laisser la réservation sans suite.
    // Acompte bloqué : quelqu'un doit s'engager, la direction à défaut.
    if (alertes.length === 0 && rdv.acompteStatut !== "AUTORISE") await sansBloquer(() => attribuerAutomatiquement(rdv));
  }
  await annoncerReservation(rdv, alertes);
}

const ouverteA = (operateurId: string) => ({ OR: [{ elargieAt: { not: null } }, { prioritaireId: operateurId }] });

async function demande(rdvId: string, operateurId: string) {
  const r = await rendezVousAvecRelations(rdvId);
  if (!r) return null;
  const [moi, alerte] = await Promise.all([
    db.operateur.findUnique({ where: { id: operateurId }, select: { latitudeDomicile: true, longitudeDomicile: true } }),
    db.alerteLavage.findUnique({ where: { rendezVousId: rdvId } }),
  ]);
  const { latitude, longitude } = r.adresse;
  return {
    id: r.id,
    etat: "LIBRE" as const,
    dateHeure: r.dateHeure,
    dureeMinutes: r.dureeMinutes,
    ville: r.adresse.ville,
    codePostal: r.adresse.codePostal,
    prestation: titrePrestation(r.packId, r.pack.nom).trim(),
    categorie: r.categorieVehicule,
    vehicule: [r.vehicule.marque, r.vehicule.modele].filter(Boolean).join(" ") || null,
    options: r.options.map((o) => (o.quantite > 1 ? `${o.option.nom} × ${o.quantite}` : o.option.nom)),
    distanceKm:
      latitude != null && longitude != null && moi?.latitudeDomicile != null && moi.longitudeDomicile != null
        ? Math.round(haversineKm(moi.latitudeDomicile, moi.longitudeDomicile, latitude, longitude))
        : null,
    /** Le patron le sait : passé cette heure, les autres sont prévenus. */
    elargirAt: alerte?.elargieAt ? null : (alerte?.elargirAt ?? null),
  };
}
export type DemandeLavage = NonNullable<Awaited<ReturnType<typeof demande>>>;

/** Les lavages que cet opérateur peut encore prendre. */
export async function demandesOuvertes(operateurId: string): Promise<DemandeLavage[]> {
  await elargirAlertesEchues();
  const ouvertes = await db.alerteLavage.findMany({
    where: { ...ouverteA(operateurId), NOT: { refus: { has: operateurId } }, rendezVous: { ...A_PRENDRE, dateHeure: { gt: new Date() } } },
    orderBy: { rendezVous: { dateHeure: "asc" } },
    select: { rendezVousId: true },
    take: 20,
  });
  const miennes: DemandeLavage[] = [];
  for (const { rendezVousId } of ouvertes) {
    const rdv = await trouverRendezVous(rendezVousId);
    if (!rdv || !(await operateursAlertables(rdv)).some((l) => l.id === operateurId)) continue;
    const d = await demande(rendezVousId, operateurId);
    if (d) miennes.push(d);
  }
  return miennes;
}

export type LectureDemande = DemandeLavage | { id: string; etat: "A_MOI" | "PRISE" | "CLOSE" };

/** Une demande ouverte depuis une notification. Déjà prise, on n'en dit plus rien. */
export async function lireDemande(rdvId: string, operateurId: string): Promise<LectureDemande | null> {
  await elargirAlertesEchues();
  const [rdv, alerte] = await Promise.all([trouverRendezVous(rdvId), db.alerteLavage.findFirst({ where: { rendezVousId: rdvId, ...ouverteA(operateurId) } })]);
  if (!rdv || !alerte) return null;
  if (rdv.operateurId) return { id: rdvId, etat: rdv.operateurId === operateurId ? "A_MOI" : "PRISE" };
  if (!["EN_ATTENTE", "CONFIRME"].includes(rdv.statut) || rdv.dateHeure <= new Date()) return { id: rdvId, etat: "CLOSE" };
  // Hors de sa zone, ou déjà pris ailleurs à cette heure.
  if (!(await operateursAlertables(rdv)).some((l) => l.id === operateurId)) return { id: rdvId, etat: "CLOSE" };
  return demande(rdvId, operateurId);
}

export type Reponse = { ok: true } | { ok: false; erreur: string; statut: number };

/** Le premier qui accepte l'emporte : l'écriture ne passe que si la place est libre. */
export async function accepterDemande(rdvId: string, operateurId: string, acteur: Parameters<typeof journaliser>[0]["acteur"]): Promise<Reponse> {
  const etat = await lireDemande(rdvId, operateurId);
  if (!etat) return { ok: false, erreur: "Cette demande ne vous est pas proposée.", statut: 404 };
  if (etat.etat === "A_MOI") return { ok: true };
  if (etat.etat === "PRISE") return { ok: false, erreur: "Un collègue vient de prendre ce lavage.", statut: 409 };
  if (etat.etat === "CLOSE") return { ok: false, erreur: "Ce lavage n'est plus à prendre, ou vous avez déjà un rendez-vous à cette heure.", statut: 409 };

  const issue = await db.$transaction(async (tx) => {
    // Deux demandes à la même heure, acceptées coup sur coup par la même personne.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`operateur:${operateurId}`}))`;
    const rdv = await tx.rendezVous.findUniqueOrThrow({ where: { id: rdvId }, select: { id: true, dateHeure: true, dureeMinutes: true } });
    if (await occupe(operateurId, rdv as RendezVous, tx)) return "occupe";
    const { count } = await tx.rendezVous.updateMany({ where: { id: rdvId, ...A_PRENDRE }, data: { operateurId, version: { increment: 1 } } });
    if (count === 1) await rattacherLicencie(rdvId, operateurId, tx);
    return count === 1 ? "pris" : "trop-tard";
  });
  if (issue === "occupe") return { ok: false, erreur: "Vous avez déjà un rendez-vous à cette heure.", statut: 409 };
  if (issue === "trop-tard") return { ok: false, erreur: "Un collègue vient de prendre ce lavage.", statut: 409 };

  // Le lavage est à lui : ce qui suit prévient, et ne doit plus rien défaire.
  await sansBloquer(async () => {
    const rdv = (await trouverRendezVous(rdvId))!;
    if (rdv.statut === "EN_ATTENTE" && rdv.acompteStatut !== "EN_ATTENTE_PAIEMENT") await changerStatut(rdv, "CONFIRME");
    const c = await contexte(rdv);
    const prenom = c.operateur?.prenom ?? "Un opérateur";
    await historiserRdv(rdv, `Accepté par ${prenom}.`);
    await journaliser({ acteur, action: "DEMANDE_ACCEPTEE", entite: "RendezVous", entiteId: rdvId, details: { operateurId } });
    const compte = await db.utilisateur.findFirst({ where: { operateurId }, select: { id: true } });
    await oublierPropositions(rdvId, compte?.id);
    await notifierAffectation(rdv, "automatique");
    await prevenirClientRdv(rdv, "ATTRIBUE");
    await notifier(await direction(operateurId), {
      type: "DEMANDE_ACCEPTEE",
      titre: `${prenom} prend le lavage de ${c.adresse.ville}`,
      corps: `${libelleDateHeure(rdv.dateHeure)}.`,
      lien: `/back-office/rendez-vous/${rdvId}`,
    });
  });
  return { ok: true };
}

/** « Je ne peux pas » : venant du patron, les autres sont prévenus aussitôt. */
export async function refuserDemande(rdvId: string, operateurId: string): Promise<Reponse> {
  const { count } = await db.alerteLavage.updateMany({
    where: { rendezVousId: rdvId, ...ouverteA(operateurId), NOT: { refus: { has: operateurId } }, rendezVous: A_PRENDRE },
    data: { refus: { push: operateurId } },
  });
  if (count === 0) return { ok: true };
  const alerte = await db.alerteLavage.findUniqueOrThrow({ where: { rendezVousId: rdvId } });
  if (!alerte.elargieAt) await elargirAlerte(rdvId);
  else
    await sansBloquer(async () => {
      const rdv = await trouverRendezVous(rdvId);
      if (rdv && !(await operateursAlertables(rdv)).some((l) => !alerte.refus.includes(l.id))) await signalerSansPreneur(rdv);
    });
  return { ok: true };
}
