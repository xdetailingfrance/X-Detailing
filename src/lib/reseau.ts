/**
 * Le réseau de licenciés : quel secteur couvre une adresse, et qui la sert.
 *
 * Deux sortes de secteurs. Ceux de X Detailing (un centre, un rayon), servis
 * par son équipe. Ceux du réseau, faits de communes entières, confiés à un
 * licencié au plus : ses demandes ne vont qu'à lui. Sans secteur du réseau,
 * rien de ce fichier ne change quoi que ce soit.
 */
import { db, type Tx } from "@/lib/db";
import { haversineKm } from "@/lib/geo";
import type { Prisma } from "@/generated/prisma/client";
import { connectActif, paiementEnLigneActif } from "@/lib/stripe";

/** La banque des communes n'a pas répondu : on prend la mairie connue la plus proche. */
const MAIRIE_PROCHE_KM = 4;
const AVEC_LICENCIE = { licencie: { include: { operateur: true } } } as const;
export type SecteurServi = Prisma.SecteurGetPayload<{ include: typeof AVEC_LICENCIE }>;

/** Laveurs de X Detailing, par opposition à ceux du réseau. */
export const EQUIPE = { licencie: { is: null } } satisfies Prisma.OperateurWhereInput;

/**
 * Ce que X Detailing facture elle-même : ses lavages, et ceux des sociétés
 * sous contrat, qui restent ses clientes où que le lavage ait lieu.
 */
export const FACTURE_PAR_XD = { OR: [{ licencieId: null }, { entrepriseId: { not: null } }] } satisfies Prisma.RendezVousWhereInput;
export const FACTURE_PAR_LICENCIE = { licencieId: { not: null }, entrepriseId: null } satisfies Prisma.RendezVousWhereInput;

const connues = new Map<string, string>();

/** Code INSEE de la commune qui contient ce point ; null si le service se tait. */
async function communeDuPoint(latitude: number, longitude: number): Promise<string | null> {
  const cle = `${latitude.toFixed(5)},${longitude.toFixed(5)}`;
  const deja = connues.get(cle);
  if (deja) return deja;
  try {
    const res = await fetch(`https://geo.api.gouv.fr/communes?lat=${latitude}&lon=${longitude}&fields=code`, { signal: AbortSignal.timeout(3000) });
    const code = res.ok ? ((await res.json()) as { code?: string }[])[0]?.code : undefined;
    if (!code) return null;
    if (connues.size > 2000) connues.clear();
    connues.set(cle, code);
    return code;
  } catch {
    return null;
  }
}

/** Le secteur dont une commune contient ce point. Null : aucune commune attribuée ici. */
export async function secteurParCommune(latitude: number, longitude: number, tx: Tx = db): Promise<SecteurServi | null> {
  const communes = await tx.secteurCommune.findMany({ select: { codeInsee: true, latitude: true, longitude: true, secteurId: true } });
  // Loin de toute commune attribuée, inutile d'interroger un service tiers.
  const voisines = communes
    .map((c) => ({ ...c, km: haversineKm(c.latitude, c.longitude, latitude, longitude) }))
    .filter((c) => c.km < 40)
    .sort((a, b) => a.km - b.km);
  if (voisines.length === 0) return null;
  const code = await communeDuPoint(latitude, longitude);
  const commune = code ? voisines.find((c) => c.codeInsee === code) : voisines[0].km <= MAIRIE_PROCHE_KM ? voisines[0] : undefined;
  return commune ? tx.secteur.findUnique({ where: { id: commune.secteurId }, include: AVEC_LICENCIE }) : null;
}

export async function secteurReseau(latitude: number, longitude: number, tx: Tx = db) {
  const secteur = await secteurParCommune(latitude, longitude, tx);
  return secteur?.reseau ? secteur : null;
}

/** Ce qui empêche un secteur du réseau de recevoir des réservations. */
export function obstacles(secteur: SecteurServi): string[] {
  const l = secteur.licencie;
  if (!l) return ["aucun licencié"];
  return [
    l.statut !== "ACTIF" && "licencié non actif",
    l.operateur?.statut !== "ACTIF" && "laveur suspendu",
    secteur.prixKm === null && "prix au kilomètre à régler",
    // Sans compte Stripe à lui, l'argent du client arriverait chez X Detailing.
    paiementEnLigneActif() && !(l.stripePret && connectActif()) && "compte Stripe du licencié à terminer",
  ].filter((x): x is string => Boolean(x));
}

/** Le laveur du secteur, seulement si le secteur est en service. */
export const laveurDuSecteur = (secteur: SecteurServi) => (obstacles(secteur).length === 0 ? secteur.licencie!.operateur! : null);

/** Le secteur du réseau où se trouve une adresse enregistrée, s'il y en a un. */
export async function secteurReseauDeLAdresse(adresseId: string, tx: Tx = db) {
  const a = await tx.adresse.findUnique({ where: { id: adresseId }, select: { latitude: true, longitude: true } });
  return a?.latitude != null && a.longitude != null ? ((await secteurReseau(a.latitude, a.longitude, tx))?.id ?? null) : null;
}

/** Une position près d'une commune attribuée est crédible, même loin de Bordeaux. */
export async function presDUneCommune(latitude: number, longitude: number, tx: Tx = db) {
  const communes = await tx.secteurCommune.findMany({ select: { latitude: true, longitude: true } });
  return communes.some((c) => haversineKm(c.latitude, c.longitude, latitude, longitude) <= 40);
}

/** Inscrit au dossier le licencié du laveur choisi, ou l'en retire. */
export async function rattacherLicencie(rdvId: string, operateurId: string, tx: Tx = db) {
  const licencie = await tx.licencie.findUnique({ where: { operateurId }, select: { id: true } });
  await tx.rendezVous.updateMany({ where: { id: rdvId, licencieId: { not: licencie?.id ?? null } }, data: { licencieId: licencie?.id ?? null } });
  if (licencie) await tx.rendezVous.updateMany({ where: { id: rdvId, licencieId: null }, data: { licencieId: licencie.id } });
}

/**
 * L'acompte est déjà bloqué ou versé pour quelqu'un d'autre : confier le
 * lavage ailleurs laisserait l'argent chez celui qui ne vient pas.
 */
export async function acompteAilleurs(rdv: { id: string; acompteStatut: string | null }, operateurId: string) {
  if (rdv.acompteStatut !== "AUTORISE" && rdv.acompteStatut !== "PAYE") return false;
  const ligne = await db.rendezVous.findUnique({ where: { id: rdv.id }, select: { stripeDestination: true } });
  if (!ligne?.stripeDestination) return false;
  const licencie = await db.licencie.findUnique({ where: { operateurId }, select: { stripeCompteId: true } });
  return licencie?.stripeCompteId !== ligne.stripeDestination;
}
