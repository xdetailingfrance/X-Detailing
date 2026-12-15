/**
 * Le chemin d'accès unique de l'Espace Pro.
 *
 * Toute lecture faite pour un professionnel passe par ici, et toute lecture
 * faite ici est filtrée sur l'entreprise portée par la SESSION — jamais sur
 * un identifiant reçu du navigateur. C'est ce qui garantit le cloisonnement
 * exigé au cahier des charges : un utilisateur de la société A qui
 * changerait l'identifiant dans une URL n'atteint rien d'autre que la
 * société A, parce que l'identifiant de l'URL n'entre jamais dans la
 * requête.
 *
 * Le corollaire est une discipline : aucune requête professionnelle ne
 * s'écrit ailleurs. Une requête `db.rendezVous.findMany` posée dans une
 * page de l'espace pro contournerait ce fichier, donc le cloisonnement.
 */
import type { Prisma } from "@/generated/prisma/client";
import { db, sansDecimal, versRdv, type Tx } from "@/lib/db";
import { cookies } from "next/headers";
import { getSession } from "@/lib/session";
import type { SessionPayload } from "@/lib/auth";
import { ajouterSite, modifierSite, retirerSite, type DonneesSite } from "@/lib/entreprises";
import { aLaPermission } from "@/lib/permissions";
import { estRolePro, statutPaiement, type RolePro } from "@/lib/pro";
import { debutMoisParis, moisParis } from "@/lib/heure";

export type ContextePro = {
  utilisateurId: string;
  email: string;
  /** Rôle professionnel, ou « DIRECTION » quand la direction regarde. */
  role: RolePro | "DIRECTION";
  entrepriseId: string;
  /**
   * Vrai en mode aperçu : la direction ouvre l'espace d'un client pour voir
   * ce qu'il voit. Toute écriture est alors refusée — on regarde, on ne
   * réserve pas à la place du client.
   */
  lectureSeule: boolean;
};

/**
 * Le contexte professionnel de l'appelant, ou null s'il n'en a pas.
 *
 * `entrepriseDemandee` n'est lu QUE pour la direction en mode aperçu. Pour
 * un compte professionnel il est purement et simplement ignoré : sa société
 * vient de son cookie signé.
 */
export const COOKIE_APERCU = "xd_apercu_pro";

export async function contextePro(entrepriseDemandee?: string | null): Promise<ContextePro | null> {
  const session = await getSession();
  if (!session) return null;
  /*
   * Le mode aperçu de la direction.
   *
   * La société regardée est posée dans un cookie par une route
   * d'administration, et non lue dans l'URL : une mise en page ne reçoit
   * pas les paramètres de requête, et surtout, un identifiant d'URL
   * ressemblerait trop à ce que le cloisonnement interdit.
   *
   * Ce cookie n'ouvre rien à personne d'autre : la règle ci-dessous ne le
   * regarde que pour un compte interne ayant la permission « pro », qui a
   * de toute façon accès à toutes les fiches depuis le back-office. Pour un
   * compte professionnel il est purement ignoré.
   */
  const apercu = estRolePro(session.role) ? null : (await cookies()).get(COOKIE_APERCU)?.value;
  return contexteDepuisSession(session, entrepriseDemandee ?? apercu ?? null);
}

/**
 * La règle elle-même, isolée de la lecture du cookie.
 *
 * Séparée pour être vérifiable : les tests de cloisonnement l'appellent
 * directement et prouvent qu'un identifiant d'entreprise envoyé par le
 * navigateur n'a aucun effet sur un compte professionnel. La session, elle,
 * n'est lue qu'à un seul endroit — juste au-dessus.
 */
export function contexteDepuisSession(
  session: SessionPayload | null,
  entrepriseDemandee?: string | null
): ContextePro | null {
  if (!session) return null;

  if (estRolePro(session.role)) {
    if (!session.entrepriseId) return null;
    return {
      utilisateurId: session.sub,
      email: session.email,
      role: session.role,
      entrepriseId: session.entrepriseId,
      lectureSeule: false,
    };
  }

  if (aLaPermission(session.role, "pro") && entrepriseDemandee) {
    return {
      utilisateurId: session.sub,
      email: session.email,
      role: "DIRECTION",
      entrepriseId: entrepriseDemandee,
      lectureSeule: true,
    };
  }

  return null;
}

// --- Société et contrat ----------------------------------------------------

export async function entrepriseDuContexte(ctx: ContextePro, tx: Tx = db) {
  const ligne = await tx.entreprise.findFirst({
    // Une société retirée ne rouvre pas son espace parce qu'un cookie
    // traîne encore : la session survit à la révocation des comptes, pas
    // la porte. Ici elle se referme pour de bon.
    where: { id: ctx.entrepriseId, archiveeLe: null },
    include: {
      client: { include: { adresses: { where: { actif: true }, orderBy: { createdAt: "asc" } } } },
    },
  });
  return ligne ? sansDecimal(ligne) : null;
}

export type EntreprisePro = NonNullable<Awaited<ReturnType<typeof entrepriseDuContexte>>>;

const INCLUDE_CONTRAT = {
  tarifs: { include: { pack: true }, orderBy: { prixHt: "asc" } },
  supplements: { orderBy: { libelle: "asc" } },
} satisfies Prisma.ContratInclude;

/**
 * Le contrat sous lequel la société peut réserver aujourd'hui, ou null.
 *
 * « En test » et « actif » ouvrent les mêmes droits : un professionnel en
 * période d'essai travaille normalement, sans contrat signé.
 */
export async function contratApplicable(entrepriseId: string, tx: Tx = db) {
  const ligne = await tx.contrat.findFirst({
    where: { entrepriseId, statut: { in: ["ACTIF", "EN_TEST"] } },
    include: INCLUDE_CONTRAT,
    orderBy: { version: "desc" },
  });
  return ligne ? sansDecimal(ligne) : null;
}

/** Le dernier contrat, quel que soit son statut : la page « Mon contrat ». */
export async function dernierContrat(entrepriseId: string, tx: Tx = db) {
  const ligne = await tx.contrat.findFirst({
    where: { entrepriseId },
    include: INCLUDE_CONTRAT,
    orderBy: { version: "desc" },
  });
  return ligne ? sansDecimal(ligne) : null;
}

export type ContratComplet = NonNullable<Awaited<ReturnType<typeof dernierContrat>>>;

// --- Rendez-vous -----------------------------------------------------------

const INCLUDE_RDV_PRO = {
  vehicule: true,
  adresse: true,
  pack: true,
  options: { include: { option: true } },
  reservePar: { select: { id: true, email: true, nom: true } },
  paiements: { orderBy: { date: "asc" } },
} satisfies Prisma.RendezVousInclude;

/**
 * Les rendez-vous de LA société du contexte. Le filtre sur l'entreprise est
 * écrit ici et nulle part ailleurs : un appelant ne peut pas l'oublier.
 */
export async function rendezVousDeLEntreprise(
  ctx: ContextePro,
  filtres: Prisma.RendezVousWhereInput = {},
  limite = 200,
  tx: Tx = db
) {
  const lignes = await tx.rendezVous.findMany({
    where: { ...filtres, entrepriseId: ctx.entrepriseId },
    include: INCLUDE_RDV_PRO,
    orderBy: { dateHeure: "desc" },
    take: limite,
  });
  return lignes.map(versRdv);
}

export type RdvPro = Awaited<ReturnType<typeof rendezVousDeLEntreprise>>[number];

/**
 * Un rendez-vous de la société, ou null.
 *
 * Null quand il n'existe pas ET quand il appartient à une autre société :
 * les deux cas se répondent par un 404, pour ne pas révéler l'existence
 * d'un dossier qui n'est pas le sien.
 */
export async function rendezVousPro(ctx: ContextePro, id: string, tx: Tx = db) {
  const ligne = await tx.rendezVous.findFirst({
    where: { id, entrepriseId: ctx.entrepriseId },
    include: INCLUDE_RDV_PRO,
  });
  return ligne ? versRdv(ligne) : null;
}

/** Les prochains rendez-vous, du plus proche au plus lointain. */
export async function prochainsRendezVous(ctx: ContextePro, limite = 10, tx: Tx = db) {
  const lignes = await tx.rendezVous.findMany({
    where: { entrepriseId: ctx.entrepriseId, statut: { not: "ANNULE" }, dateHeure: { gte: new Date() } },
    include: INCLUDE_RDV_PRO,
    orderBy: { dateHeure: "asc" },
    take: limite,
  });
  return lignes.map(versRdv);
}

// --- Factures --------------------------------------------------------------

/** Les factures émises à la société, de la plus récente à la plus ancienne. */
export async function facturesDeLEntreprise(ctx: ContextePro, limite = 300, tx: Tx = db) {
  const lignes = await tx.rendezVous.findMany({
    where: { entrepriseId: ctx.entrepriseId, numeroFacture: { not: null } },
    include: INCLUDE_RDV_PRO,
    orderBy: { dateHeure: "desc" },
    take: limite,
  });
  return lignes.map(versRdv);
}

export type FacturePro = Awaited<ReturnType<typeof facturesDeLEntreprise>>[number];

/** Ce qui a été encaissé sur une facture, et où en est son règlement. */
export function reglementFacture(facture: Pick<FacturePro, "prixTotal" | "dateEcheance" | "paiements">, maintenant = new Date()) {
  const encaisse = Math.round(facture.paiements.reduce((somme, p) => somme + p.montant, 0) * 100) / 100;
  return {
    encaisse,
    reste: Math.round((facture.prixTotal - encaisse) * 100) / 100,
    statut: statutPaiement(facture.prixTotal, encaisse, facture.dateEcheance, maintenant),
  };
}

// --- Flotte et sites -------------------------------------------------------

/** Les véhicules de la société, avec le nombre de passages. */
export async function vehiculesDeLEntreprise(ctx: ContextePro, tx: Tx = db) {
  const entreprise = await tx.entreprise.findUnique({
    where: { id: ctx.entrepriseId },
    select: { clientId: true },
  });
  if (!entreprise) return [];
  const lignes = await tx.vehicule.findMany({
    where: { clientId: entreprise.clientId },
    include: { _count: { select: { rendezVous: true } } },
    orderBy: { createdAt: "desc" },
  });
  return lignes;
}

/** L'historique d'un véhicule, par sa plaque : toutes ses prestations. */
export async function historiqueVehicule(ctx: ContextePro, vehiculeId: string, tx: Tx = db) {
  return rendezVousDeLEntreprise(ctx, { vehiculeId }, 100, tx);
}

export async function sitesDeLEntreprise(ctx: ContextePro, tx: Tx = db) {
  const entreprise = await tx.entreprise.findUnique({
    where: { id: ctx.entrepriseId },
    select: { clientId: true },
  });
  if (!entreprise) return [];
  // Les sites retirés sortent des listes mais restent attachés aux
  // rendez-vous passés : on ne réserve plus dessus, on les y relit.
  return tx.adresse.findMany({
    where: { clientId: entreprise.clientId, actif: true },
    orderBy: { createdAt: "asc" },
  });
}

/**
 * Les sites, gérés par la société elle-même.
 *
 * Chaque opération repart de la société portée par la session et vérifie
 * que le site lui appartient : un identifiant venu du navigateur ne suffit
 * jamais, même pour sa propre adresse.
 */
export async function ajouterSitePro(ctx: ContextePro, site: DonneesSite) {
  return ajouterSite(ctx.entrepriseId, site);
}

export async function modifierSitePro(ctx: ContextePro, siteId: string, site: DonneesSite) {
  return modifierSite(ctx.entrepriseId, siteId, site);
}

export async function retirerSitePro(ctx: ContextePro, siteId: string) {
  return retirerSite(ctx.entrepriseId, siteId);
}

// --- Équipe ----------------------------------------------------------------

export async function equipeDeLEntreprise(ctx: ContextePro, tx: Tx = db) {
  return tx.utilisateur.findMany({
    where: { entrepriseId: ctx.entrepriseId },
    select: { id: true, email: true, nom: true, role: true, actif: true, createdAt: true },
    orderBy: { createdAt: "asc" },
  });
}

export async function invitationsEnCours(ctx: ContextePro, tx: Tx = db) {
  return tx.invitation.findMany({
    where: { entrepriseId: ctx.entrepriseId, utiliseeLe: null, expireLe: { gt: new Date() } },
    select: { id: true, email: true, role: true, expireLe: true, createdAt: true },
    orderBy: { createdAt: "desc" },
  });
}

// --- Notifications ---------------------------------------------------------

export async function notificationsDe(utilisateurId: string, limite = 30, tx: Tx = db) {
  return tx.notificationPro.findMany({
    where: { utilisateurId },
    orderBy: { createdAt: "desc" },
    take: limite,
  });
}

export async function compterNonLues(utilisateurId: string, tx: Tx = db) {
  return tx.notificationPro.count({ where: { utilisateurId, lu: false } });
}

// --- Tableau de bord -------------------------------------------------------

export type TableauDeBordPro = {
  mois: string;
  vehiculesDuMois: number;
  htDuMois: number;
  ttcDuMois: number;
  resteDu: number;
  enRetard: number;
  facturesEnAttente: number;
};

/**
 * Les chiffres du mois en cours, calculés et non saisis.
 *
 * Le HT vient des montants figés à la réservation quand ils existent ; une
 * prestation sans HT figé (un dossier antérieur au contrat) est ventilée au
 * taux du contrat plutôt que comptée à zéro.
 */
export async function tableauDeBord(ctx: ContextePro, tauxTva: number, tx: Tx = db): Promise<TableauDeBordPro> {
  const debut = debutMoisParis(new Date());
  const duMois = await tx.rendezVous.findMany({
    where: { entrepriseId: ctx.entrepriseId, statut: { not: "ANNULE" }, dateHeure: { gte: debut } },
    select: { prixTotal: true, prixHt: true },
  });
  const factures = await tx.rendezVous.findMany({
    where: { entrepriseId: ctx.entrepriseId, numeroFacture: { not: null } },
    select: { prixTotal: true, dateEcheance: true, paiements: { select: { montant: true } } },
  });

  const maintenant = new Date();
  let resteDu = 0;
  let enRetard = 0;
  let facturesEnAttente = 0;
  for (const facture of factures) {
    const total = facture.prixTotal.toNumber();
    const encaisse = facture.paiements.reduce((somme, p) => somme + p.montant.toNumber(), 0);
    const reste = Math.round((total - encaisse) * 100) / 100;
    if (reste <= 0) continue;
    resteDu += reste;
    facturesEnAttente += 1;
    if (statutPaiement(total, encaisse, facture.dateEcheance, maintenant) === "EN_RETARD") enRetard += reste;
  }

  const ttcDuMois = duMois.reduce((somme, r) => somme + r.prixTotal.toNumber(), 0);
  const htDuMois = duMois.reduce(
    (somme, r) => somme + (r.prixHt ? r.prixHt.toNumber() : r.prixTotal.toNumber() / (1 + tauxTva)),
    0
  );

  const arrondi = (valeur: number) => Math.round(valeur * 100) / 100;
  return {
    mois: moisParis(),
    vehiculesDuMois: duMois.length,
    htDuMois: arrondi(htDuMois),
    ttcDuMois: arrondi(ttcDuMois),
    resteDu: arrondi(resteDu),
    enRetard: arrondi(enRetard),
    facturesEnAttente,
  };
}
