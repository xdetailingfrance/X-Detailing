/**
 * Barème de déplacement applicable à une adresse.
 *
 * Le secteur qui couvre l'adresse décide à la fois du point de départ (sa
 * ville au centre) et des tranches facturées. À défaut de secteur couvrant,
 * on retombe sur le barème historique depuis Pompignac — ce qui est le
 * comportement d'aujourd'hui, tant qu'aucun périmètre n'est renseigné.
 *
 * Séparé de lib/deplacement.ts, qui reste sans accès à la base parce que le
 * tunnel de réservation l'importe et tourne dans le navigateur.
 */
import { db, type Tx } from "@/lib/db";
import { haversineKm, itineraireRoutier } from "@/lib/geo";
import { laveurDuSecteur, secteurReseau } from "@/lib/reseau";
import {
  DEPART,
  TRANCHES_DEPLACEMENT,
  type Deplacement,
  type Tranche,
  calculerDeplacementDepuis,
  distanceMaxTarifee,
  lireTranches,
} from "@/lib/deplacement";

export type BaremeApplicable = {
  depart: { latitude: number; longitude: number; libelle: string };
  tranches: ReadonlyArray<Tranche>;
  secteur: { id: string; nom: string } | null;
};

/** Le secteur dont le périmètre contient ce point, le plus serré d'abord. */
export async function secteurCouvrant(latitude: number, longitude: number, tx: Tx = db) {
  const secteurs = await tx.secteur.findMany({
    where: { reseau: false, latitude: { not: null }, longitude: { not: null }, rayonKm: { not: null } },
  });
  const couvrants = secteurs
    .map((s) => ({ secteur: s, distance: haversineKm(s.latitude!, s.longitude!, latitude, longitude) }))
    .filter(({ secteur, distance }) => distance <= secteur.rayonKm!)
    // Deux périmètres qui se chevauchent : le plus proche du centre l'emporte,
    // c'est celui qui décrit le mieux l'endroit.
    .sort((a, b) => a.distance - b.distance);
  return couvrants[0]?.secteur ?? null;
}

export async function baremePour(latitude: number, longitude: number, tx: Tx = db): Promise<BaremeApplicable> {
  const secteur = await secteurCouvrant(latitude, longitude, tx);
  if (!secteur || secteur.latitude == null || secteur.longitude == null) {
    return { depart: DEPART, tranches: TRANCHES_DEPLACEMENT, secteur: null };
  }
  return {
    depart: { latitude: secteur.latitude, longitude: secteur.longitude, libelle: secteur.ville ?? secteur.nom },
    tranches: lireTranches(secteur.tranches) ?? TRANCHES_DEPLACEMENT,
    secteur: { id: secteur.id, nom: secteur.nom },
  };
}

/** Distance et frais pour une adresse, au barème de son secteur. */
export async function deplacementPourAdresse(latitude: number, longitude: number, tx: Tx = db): Promise<Deplacement & { secteurReseauId?: string }> {
  const reseau = await secteurReseau(latitude, longitude, tx);
  if (reseau) {
    const secteur = { id: reseau.id, nom: reseau.nom };
    const l = reseau.licencie;
    // Secteur ouvert, pas encore servi : la liste d'attente, jamais un faux prix.
    if (!laveurDuSecteur(reseau) || l?.latitude == null || l.longitude == null) return { distanceKm: null, frais: null, horsBareme: true, secteur };
    const route = await itineraireRoutier(l.latitude, l.longitude, latitude, longitude);
    if (!route) return { distanceKm: null, frais: null, horsBareme: false, secteur, secteurReseauId: reseau.id };
    const payants = Math.max(0, route.distanceKm - reseau.kmOfferts);
    return { distanceKm: route.distanceKm, frais: Math.round(payants * reseau.prixKm!.toNumber() * 100) / 100, horsBareme: false, secteur, secteurReseauId: reseau.id };
  }
  const bareme = await baremePour(latitude, longitude, tx);
  const deplacement = await calculerDeplacementDepuis(bareme.depart, latitude, longitude, bareme.tranches);
  return { ...deplacement, secteur: bareme.secteur };
}

/**
 * Ce qui peut s'annoncer avant de connaître l'adresse : la distance offerte
 * et la distance couverte par TOUS les barèmes en service.
 */
export async function zoneAnnoncee() {
  const secteurs = await db.secteur.findMany({ where: { reseau: false, latitude: { not: null }, longitude: { not: null }, rayonKm: { not: null } }, select: { tranches: true } });
  const baremes = [TRANCHES_DEPLACEMENT, ...secteurs.map((s) => lireTranches(s.tranches) ?? TRANCHES_DEPLACEMENT)];
  return {
    offertKm: Math.min(...baremes.map((b) => Math.max(0, ...b.filter((t) => t.prix === 0).map((t) => t.jusquaKm)))),
    maxKm: Math.min(...baremes.map((b) => distanceMaxTarifee(b))),
  };
}

/**
 * Le terrain de X Detailing, qu'aucun licencié ne peut recevoir. Sans périmètre
 * enregistré, c'est la zone que couvre le barème par défaut.
 */
export async function terrainMaison() {
  const secteurs = await db.secteur.findMany({ where: { reseau: false, latitude: { not: null }, longitude: { not: null }, rayonKm: { not: null } }, select: { nom: true, latitude: true, longitude: true, rayonKm: true } });
  if (secteurs.length === 0) return [{ nom: "X Detailing", latitude: DEPART.latitude, longitude: DEPART.longitude, rayonKm: distanceMaxTarifee(TRANCHES_DEPLACEMENT) }];
  return secteurs.map((s) => ({ nom: s.nom, latitude: s.latitude!, longitude: s.longitude!, rayonKm: s.rayonKm! }));
}
