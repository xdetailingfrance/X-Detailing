/**
 * Où en est l'opérateur qui roule vers son client : la même réponse pour la
 * page de suivi du site et pour l'application. Rien n'est exposé hors trajet.
 */
import { estimerTrajetMinutes, haversineKm, itineraireRoutier } from "@/lib/geo";

type Lieu = { latitude: number | null; longitude: number | null };
type Trajet = { distanceKm: number | null; minutes: number | null; trace: [number, number][] };
export type RdvSuivi = {
  id: string;
  statut: string;
  positionLatitude?: number | null;
  positionLongitude?: number | null;
  positionAt?: Date | null;
};

// Le client interroge plus souvent que l'opérateur n'émet : une même position
// ne se recalcule pas. Par instance du serveur, et borné.
const connus = new Map<string, { cle: string; trajet: Promise<Trajet> }>();

async function calculer(lat: number, lng: number, arrivee: Lieu): Promise<Trajet> {
  // Sans coordonnées de destination, on rend quand même la position : une
  // carte qui avance vaut mieux qu'un écran vide, même sans durée annoncée.
  if (arrivee.latitude == null || arrivee.longitude == null) return { distanceKm: null, minutes: null, trace: [] };
  const route = await itineraireRoutier(lat, lng, arrivee.latitude, arrivee.longitude);
  if (route) return route;
  // Repli géométrique : le service d'itinéraires ne doit pas faire
  // disparaître l'information, seulement la rendre moins précise.
  const distanceKm = Math.round(haversineKm(lat, lng, arrivee.latitude, arrivee.longitude) * 10) / 10;
  return { distanceKm, minutes: Math.round(estimerTrajetMinutes(distanceKm)), trace: [] };
}

export async function trajetEnCours(rdv: RdvSuivi, arrivee: Lieu) {
  const { positionLatitude: latitude, positionLongitude: longitude } = rdv;
  if (rdv.statut !== "EN_ROUTE" || latitude == null || longitude == null) return null;
  const cle = [latitude, longitude, arrivee.latitude, arrivee.longitude].join("|");
  let connu = connus.get(rdv.id);
  if (connu?.cle !== cle) {
    if (connus.size > 200) connus.clear();
    connu = { cle, trajet: calculer(latitude, longitude, arrivee) };
    connus.set(rdv.id, connu);
  }
  return { latitude, longitude, positionAt: rdv.positionAt ?? null, ...(await connu!.trajet) };
}
