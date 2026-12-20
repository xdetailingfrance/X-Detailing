/**
 * Les laveurs qui se sont dits disponibles, et où, à peu près.
 *
 * C'est l'opérateur qui se déclare, téléphone en main ; rien n'est relevé
 * sans lui. Le public ne reçoit ni nom ni position exacte, et un laveur
 * encore chez lui est compté sans être placé sur la carte.
 */
import { db } from "@/lib/db";
import { haversineKm } from "@/lib/geo";

const VALIDITE_MINUTES = 60;
const CHEZ_LUI_KM = 2;
/** Passé ce délai, une mission jamais clôturée ne cache plus le laveur. */
const MISSION_OUBLIEE_HEURES = 12;
const EN_MISSION = ["EN_ROUTE", "ARRIVE", "CONTROLE", "PHOTOS_AVANT", "LAVAGE", "PHOTOS_APRES", "PAIEMENT", "EN_COURS"] as const;
const limite = () => new Date(Date.now() - VALIDITE_MINUTES * 60000);

export const seDireDisponible = (operateurId: string, latitude: number, longitude: number) =>
  db.operateur.updateMany({ where: { id: operateurId, statut: "ACTIF" }, data: { dispoLatitude: latitude, dispoLongitude: longitude, dispoAt: new Date() } });

export const seRetirer = (operateurId: string) =>
  db.operateur.updateMany({ where: { id: operateurId }, data: { dispoLatitude: null, dispoLongitude: null, dispoAt: null } });

export const estDisponible = async (operateurId: string) => (await db.operateur.count({ where: { id: operateurId, dispoAt: { gt: limite() } } })) > 0;

/** Au centième de degré, soit environ un kilomètre. */
const aPeuPres = (n: number) => Math.round(n * 100) / 100;

export async function camionsDisponibles() {
  const laveurs = await db.operateur.findMany({
    where: { statut: "ACTIF", dispoAt: { gt: limite() }, rendezVous: { none: { statut: { in: [...EN_MISSION] }, dateHeure: { gt: new Date(Date.now() - MISSION_OUBLIEE_HEURES * 3600000) } } } },
    select: { dispoLatitude: true, dispoLongitude: true, latitudeDomicile: true, longitudeDomicile: true },
  });
  return {
    disponibles: laveurs.length,
    camions: laveurs.flatMap((l) => {
      if (l.dispoLatitude == null || l.dispoLongitude == null) return [];
      const chezLui =
        l.latitudeDomicile != null && l.longitudeDomicile != null && haversineKm(l.dispoLatitude, l.dispoLongitude, l.latitudeDomicile, l.longitudeDomicile) < CHEZ_LUI_KM;
      return chezLui ? [] : [{ latitude: aPeuPres(l.dispoLatitude), longitude: aPeuPres(l.dispoLongitude) }];
    }),
  };
}
