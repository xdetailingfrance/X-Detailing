/**
 * Une demande attend une réponse, puis s'annule d'elle-même.
 *
 * L'acompte est bloqué sur la carte, pas débité. Sans acceptation à temps, le
 * blocage est levé et le client prévenu : il ne paie jamais pour rien.
 */
import { elargirAlertesEchues, oublierPropositions, relancerDemande } from "@/lib/alertes";
import { db, historiserRdv } from "@/lib/db";
import { emailDemandeSansReponse } from "@/lib/email";
import { dateParis, decalerJour, formatParis, jourParis, libelleDateHeure } from "@/lib/heure";
import { prevenirClientRdv, prevenirDirection, sansBloquer } from "@/lib/notificationsRdv";
import { encaisserAcompte, libererAcompte, paiementEnLigneActif, stripe } from "@/lib/paiement";
import { trouverRendezVous } from "@/lib/rendezVous";
import { MODELES_SMS, smsAuClient } from "@/lib/sms";

const MINUTE = 60_000;
/** La nuit, personne ne répond : le délai court jusqu'au matin. */
const NUIT = { de: 20, a: 8, reponse: "10:00" };
/** Le rappel aux laveurs, avant l'échéance. */
const RELANCE_MINUTES = 60;
/** Stripe ne ferme pas une page avant trente minutes. */
const REVEIL_MINIMUM_MINUTES = 31;
/** Bornes du réglage. Stripe ferme une page au bout d'un jour au plus. */
export const DELAI_REGLABLE = { min: 30, max: 720 };

/**
 * Jusqu'à quand attendre. Une demande du soir ou de la nuit se traite le
 * matin, et on répond toujours avant l'heure du lavage.
 */
export function echeanceReponse(maintenant: Date, lavage: Date, delaiMinutes: number) {
  const heure = Number(formatParis(maintenant, { hour: "2-digit", hourCycle: "h23" }).replace(/\D/g, ""));
  const jour = jourParis(maintenant);
  const normale = maintenant.getTime() + delaiMinutes * MINUTE;
  const matin = heure >= NUIT.de ? dateParis(decalerJour(jour, 1), NUIT.reponse) : heure < NUIT.a ? dateParis(jour, NUIT.reponse) : null;
  const voulue = Math.max(normale, matin?.getTime() ?? 0);
  return new Date(Math.max(maintenant.getTime() + 15 * MINUTE, Math.min(voulue, lavage.getTime() - 15 * MINUTE)));
}

/**
 * L'hébergement ne réveille le site que deux fois par jour. Stripe, lui,
 * prévient à l'heure dite qu'une page de paiement a expiré : une page que
 * personne ne reçoit sert de minuteur. Sans elle, `rattraperRetards` annule
 * la demande à la première visite.
 */
export async function programmerReveils(rdvId: string, reponseAvant: Date) {
  if (!paiementEnLigneActif()) return;
  const minimum = Date.now() + REVEIL_MINIMUM_MINUTES * MINUTE;
  const relance = reponseAvant.getTime() - RELANCE_MINUTES * MINUTE;
  const reveils = [...(relance >= minimum ? [relance] : []), Math.max(minimum, reponseAvant.getTime() + 5000)];
  await Promise.all(
    reveils.map((a) =>
      stripe().checkout.sessions.create({
        mode: "payment",
        expires_at: Math.ceil(a / 1000),
        line_items: [{ quantity: 1, price_data: { currency: "eur", unit_amount: 100, product_data: { name: "Minuteur interne, ne pas régler" } } }],
        metadata: { type: "minuteur", rdvId },
        success_url: "https://www.xdetailing.fr/",
      })
    )
  );
}

const SANS_REPONSE = { statut: "EN_ATTENTE" as const, operateurId: null, acompteStatut: "AUTORISE" as const };

/**
 * Ferme une demande que personne n'a prise. Faux si un laveur vient de
 * l'accepter : l'écriture ne passe que si la place est encore libre.
 */
export async function fermerDemande(rdvId: string, raison: string, echues = false) {
  const { count } = await db.rendezVous.updateMany({
    where: { id: rdvId, ...SANS_REPONSE, ...(echues ? { reponseAvant: { lte: new Date() } } : {}) },
    data: { statut: "ANNULE", version: { increment: 1 } },
  });
  if (count === 0) return false;
  const rdv = (await trouverRendezVous(rdvId))!;
  await historiserRdv(rdv, raison);
  await libererAcompte(rdv);
  await sansBloquer(() => oublierPropositions(rdvId));
  return true;
}

async function expirer(rdvId: string) {
  if (!(await fermerDemande(rdvId, "Personne n'a accepté à temps : demande annulée, acompte non débité.", true))) return;
  const rdv = (await trouverRendezVous(rdvId))!;
  await prevenirClientRdv(rdv, "SANS_REPONSE");
  await sansBloquer(() => emailDemandeSansReponse(rdv));
  await sansBloquer(async () => smsAuClient(rdv, await MODELES_SMS.sansReponseClient(rdv), "ANNULATION_RDV", "automatique"));
  await prevenirDirection({
    type: "DEMANDE_EXPIREE",
    titre: "Une demande est restée sans réponse",
    corps: `Celle du ${libelleDateHeure(rdv.dateHeure)} est annulée. Le client est prévenu, rien n'est débité.`,
    lien: `/back-office/rendez-vous/${rdvId}`,
  });
}

/** Un minuteur a sonné : rappel ou annulation, selon l'heure. */
export async function traiterReveil(rdvId: string) {
  const rdv = await db.rendezVous.findFirst({ where: { id: rdvId, ...SANS_REPONSE }, select: { reponseAvant: true } });
  if (!rdv?.reponseAvant) return;
  if (rdv.reponseAvant <= new Date()) await expirer(rdvId);
  else if (rdv.reponseAvant.getTime() - Date.now() <= (RELANCE_MINUTES + 5) * MINUTE) await relancerDemande(rdvId);
}

/**
 * Filet : tout ce qui aurait dû se faire et ne s'est pas fait, parce qu'un
 * minuteur ou un appel à Stripe a manqué. Sans danger à répéter.
 */
export async function rattraperRetards() {
  await sansBloquer(elargirAlertesEchues);
  const echues = await db.rendezVous.findMany({ where: { ...SANS_REPONSE, reponseAvant: { lte: new Date() } }, select: { id: true }, take: 20 });
  for (const r of echues) await sansBloquer(() => expirer(r.id));
  const restes = await db.rendezVous.findMany({
    where: { acompteStatut: "AUTORISE", OR: [{ statut: "ANNULE" }, { operateurId: { not: null } }, { statut: { not: "EN_ATTENTE" } }], updatedAt: { lt: new Date(Date.now() - MINUTE) } },
    select: { id: true },
    take: 20,
  });
  for (const r of restes) {
    await sansBloquer(async () => {
      const rdv = await trouverRendezVous(r.id);
      if (rdv) await (rdv.statut === "ANNULE" ? libererAcompte(rdv) : encaisserAcompte(rdv));
    });
  }
}
