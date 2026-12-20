/**
 * Attribution automatique d'un rendez-vous à l'opérateur qui couvre la zone.
 *
 * Le principe : un rendez-vous n'attend pas qu'un humain décide à qui il
 * revient. Chaque secteur porte un périmètre (un centre, un rayon) ; le
 * rendez-vous tombe dans celui qui le contient, et part à l'opérateur qui y
 * exerce — sans l'aval de personne.
 *
 * Tant qu'aucun secteur n'a de périmètre et qu'un seul opérateur est actif,
 * tout lui revient : c'est la situation d'aujourd'hui, et elle ne demande
 * aucun réglage. Le jour où un opérateur couvre Toulouse, il suffit de
 * renseigner son périmètre pour que les rendez-vous toulousains lui aillent
 * directement.
 */
import { db, type Tx } from "@/lib/db";
import type { RendezVous } from "@/lib/types";
import { haversineKm } from "@/lib/geo";
import { assurerGeocodage } from "@/lib/clients";
import { prevenirOperateurRdv } from "@/lib/notificationsRdv";
import { appliquerAffectation, changerStatut, notifierAffectation } from "@/lib/rendezVous";
import { evaluerCandidats } from "@/lib/affectation";
import { journaliser } from "@/lib/audit";

export type Attribution =
  | { attribue: true; operateurId: string; motif: "perimetre" | "unique" | "meilleur" }
  | { attribue: false; motif: "alerte" | "aucun-operateur" | "hors-perimetre" | "adresse-inconnue" | "aucun-disponible" };

/** Opérateurs actifs dont le secteur couvre ce point. */
export async function operateursCouvrant(latitude: number, longitude: number, tx: Tx = db) {
  const operateurs = await tx.operateur.findMany({
    where: { statut: "ACTIF", secteur: { isNot: null } },
    include: { secteur: true },
  });
  return operateurs.filter((o) => {
    const s = o.secteur;
    if (!s || s.latitude == null || s.longitude == null || s.rayonKm == null) return false;
    return haversineKm(s.latitude, s.longitude, latitude, longitude) <= s.rayonKm;
  });
}

/**
 * Opérateurs à qui proposer ce rendez-vous : actifs, avec un compte pour
 * répondre, dans la zone, et libres à cette heure. Un opérateur dont le
 * secteur n'a pas de périmètre n'est retenu que si aucun périmètre ne couvre
 * l'adresse : sans réglage, tout le monde est dans la zone.
 */
export async function operateursAlertables(rdv: RendezVous) {
  const operateurs = await db.operateur.findMany({
    where: { statut: "ACTIF", utilisateur: { actif: true } },
    include: { secteur: true, utilisateur: { select: { id: true, role: true, _count: { select: { appareils: true } } } } },
  });
  const point = await assurerGeocodage(rdv.adresseId);
  let zone = operateurs;
  if (point) {
    const couvrants = new Set((await operateursCouvrant(point.latitude, point.longitude)).map((o) => o.id));
    zone = couvrants.size
      ? operateurs.filter((o) => couvrants.has(o.id))
      : operateurs.filter((o) => o.secteur?.latitude == null || o.secteur.longitude == null || o.secteur.rayonKm == null);
  }
  const occupes = await Promise.all(zone.map((o) => occupe(o.id, rdv)));
  return zone.filter((_, i) => !occupes[i]);
}

/** L'opérateur a-t-il déjà un rendez-vous qui empiète sur celui-ci ? */
export async function occupe(operateurId: string, rdv: RendezVous, tx: Tx = db) {
  const debut = rdv.dateHeure.getTime();
  const fin = debut + rdv.dureeMinutes * 60000;
  const voisins = await tx.rendezVous.findMany({
    where: { operateurId, id: { not: rdv.id }, statut: { not: "ANNULE" }, dateHeure: { gt: new Date(debut - 86400000), lt: new Date(fin) } },
    select: { dateHeure: true, dureeMinutes: true },
  });
  return voisins.some((v) => v.dateHeure.getTime() + v.dureeMinutes * 60000 > debut);
}

/**
 * Attribue le rendez-vous et prévient qui de droit. Idempotent : un
 * rendez-vous déjà affecté n'est pas réattribué.
 */
export async function attribuerAutomatiquement(rdv: RendezVous): Promise<Attribution> {
  if (rdv.operateurId) return { attribue: true, operateurId: rdv.operateurId, motif: "perimetre" };

  const actifs = await db.operateur.count({ where: { statut: "ACTIF" } });
  if (actifs === 0) return { attribue: false, motif: "aucun-operateur" };

  // Réservé en ligne, et plusieurs laveurs peuvent y aller : on leur propose
  // (src/lib/alertes.ts), une fois l'acompte payé, au lieu de choisir pour eux.
  if (rdv.source === "SITE_CLIENT" && actifs > 1 && (await operateursAlertables(rdv)).length > 1) {
    return { attribue: false, motif: "alerte" };
  }

  const point = await assurerGeocodage(rdv.adresseId);
  let choisi: string | null = null;
  let motif: "perimetre" | "unique" | "meilleur" = "perimetre";

  if (point) {
    const couvrants = await operateursCouvrant(point.latitude, point.longitude);
    if (couvrants.length === 1) {
      choisi = couvrants[0].id;
    } else if (couvrants.length > 1) {
      // Plusieurs opérateurs couvrent la zone : on départage par le moteur
      // de tournée, pas au hasard.
      const candidats = await evaluerCandidats({
        latitude: point.latitude,
        longitude: point.longitude,
        dateHeure: rdv.dateHeure,
        dureeMinutes: rdv.dureeMinutes,
        excludeRendezVousId: rdv.id,
      });
      const retenu = candidats.find((c) => couvrants.some((o) => o.id === c.operateurId));
      if (!retenu) return { attribue: false, motif: "aucun-disponible" };
      choisi = retenu.operateurId;
      motif = "meilleur";
    }
  }

  // Aucun périmètre ne correspond — ou l'adresse n'est pas géocodée. Avec un
  // seul opérateur actif, la question ne se pose pas : tout est pour lui.
  if (!choisi) {
    if (actifs > 1) return { attribue: false, motif: point ? "hors-perimetre" : "adresse-inconnue" };
    const seul = await db.operateur.findFirstOrThrow({ where: { statut: "ACTIF" } });
    choisi = seul.id;
    motif = "unique";
  }

  await appliquerAffectation(rdv, choisi);
  /*
   * Attribuer, c'est confirmer. Il n'y a plus d'étape de validation humaine :
   * laisser le rendez-vous « en attente » le rendait indémarrable pour
   * l'opérateur, qui lisait « en attente de confirmation par la direction »
   * sans que personne n'ait de bouton pour la donner.
   *
   * Exception : un acompte en cours de paiement en ligne. Tant que Stripe
   * n'a pas répondu, le créneau n'est que bloqué — c'est enregistrerPaiement
   * qui confirmera, ou la libération automatique qui annulera.
   */
  if (rdv.statut === "EN_ATTENTE" && rdv.acompteStatut !== "EN_ATTENTE_PAIEMENT") {
    await changerStatut(rdv, "CONFIRME");
  }
  await journaliser({
    acteur: "systeme",
    action: "RDV_ATTRIBUE_AUTOMATIQUEMENT",
    entite: "RendezVous",
    entiteId: rdv.id,
    details: { operateurId: choisi, motif },
  });
  await notifierAffectation(rdv, "automatique");
  // Réservé en ligne : le téléphone sonne avec l'annonce de la réservation,
  // et pas pour un créneau que le client n'a pas encore payé.
  if (rdv.source !== "SITE_CLIENT") await prevenirOperateurRdv(rdv, "ATTRIBUE");
  return { attribue: true, operateurId: choisi, motif };
}
