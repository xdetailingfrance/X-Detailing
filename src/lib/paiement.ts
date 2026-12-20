// Paiement de l'acompte des réservations en ligne avec Stripe Checkout.
//
// Actif dès que STRIPE_SECRET_KEY est défini. Rien n'est jamais simulé :
// Stripe atteste que l'acompte est bloqué sur la carte — au retour du client
// (vérification de la session côté serveur) ou par le webhook
// checkout.session.completed. La demande part alors aux laveurs ; l'acompte
// n'est débité, et la réservation confirmée, que si l'un d'eux accepte.
//
// En attendant le paiement, le RDV bloque son créneau 30 minutes (durée de
// vie de la session Stripe) ; au-delà, ou si le client annule, il est
// annulé et le créneau libéré.
import type Stripe from "stripe";
import type { Devis, RendezVous } from "@/lib/types";
import { db, enregistrerRdv, historiserDevis, historiserRdv, versDevis, versRdv } from "@/lib/db";
import { annoncerDevis, prevenirClientRdv, prevenirOperateurRdv, sansBloquer } from "@/lib/notificationsRdv";
import { publierReservation } from "@/lib/alertes";
import { changerStatut, trouverRendezVous } from "@/lib/rendezVous";
import { appliquerActionWorkflow } from "@/lib/workflow";
import { echeanceReponse, programmerReveils } from "@/lib/delaiReponse";
import { emailAcompteDevisPaye, emailConfirmationReservation, emailDemandeRecue, emailFacture, emailNouvelleReservation } from "@/lib/email";
import { MODELES_SMS, smsAuClient } from "@/lib/sms";
import { journaliser } from "@/lib/audit";
import { compteAcompte, compteSolde, noterPart, partRetenue, repartition } from "@/lib/connect";
import { paiementEnLigneActif, stripe, surCompte } from "@/lib/stripe";

export { paiementEnLigneActif, stripe };

export const DUREE_BLOCAGE_MINUTES = 30;

// Données affichées au client après paiement, portées par la session
// Stripe elle-même (fiable même si une autre instance traite le retour).
export type MetadonneesReservation = {
  rdvId: string;
  reference: string;
  prestation: string;
  options: string;
  quand: string;
  adresse: string;
  prixTotal: string;
  acompte: string;
  prenom: string;
  packId: string;
};

export async function creerSessionPaiement(params: {
  rdv: RendezVous;
  metadonnees: MetadonneesReservation;
  email: string | null;
  origine: string;
  /** Où Stripe ramène le client ; la page d'accueil du site par défaut. */
  retour?: { reussi: string; annule: string };
}) {
  const { rdv, metadonnees } = params;
  // Secteur du réseau : le licencié encaisse, Stripe verse sa part à X Detailing.
  const secteur = rdv.secteurId ? await db.secteur.findUnique({ where: { id: rdv.secteurId }, select: { reseau: true, licencieId: true } }) : null;
  const vers = secteur?.reseau && secteur.licencieId ? await repartition(secteur.licencieId, rdv.acompte, rdv.prixTotal, 0, false) : null;
  if (secteur?.reseau && !vers) throw new Error("Secteur du réseau sans compte Stripe prêt");
  const session = await stripe().checkout.sessions.create({
    mode: "payment",
    locale: "fr",
    client_reference_id: rdv.id,
    customer_email: params.email ?? undefined,
    expires_at: Math.floor(Date.now() / 1000) + DUREE_BLOCAGE_MINUTES * 60,
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: "eur",
          unit_amount: Math.round(rdv.acompte * 100),
          product_data: {
            name: `Acompte 10 % — ${metadonnees.prestation}${metadonnees.options ? ` + ${metadonnees.options}` :""}`,
            description: `${metadonnees.quand} · ${metadonnees.adresse} · total ${metadonnees.prixTotal} €`,
          },
        },
      },
    ],
    metadata: metadonnees,
    // Bloqué sur la carte ; débité quand un laveur accepte (encaisserAcompte).
    payment_intent_data: { capture_method: "manual", metadata: { rdvId: rdv.id }, ...partRetenue(vers) },
    success_url: params.retour?.reussi ?? `${params.origine}/?paiement=reussi&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: params.retour?.annule ?? `${params.origine}/?paiement=annule&session_id={CHECKOUT_SESSION_ID}`,
  }, surCompte(vers?.destination));
  rdv.stripeSessionId = session.id;
  rdv.acompteStatut = "EN_ATTENTE_PAIEMENT";
  await enregistrerRdv(rdv);
  if (vers) await db.rendezVous.update({ where: { id: rdv.id }, data: { stripeDestination: vers.destination, licencieId: secteur!.licencieId } });
  await historiserRdv(rdv, "En attente du paiement de l'acompte (Stripe).");
  return session;
}

/** Sur quel compte relire une page de paiement d'acompte : le dossier le dit, jamais l'adresse. */
const compteDeLaSession = async (sessionId: string) => (await db.rendezVous.findFirst({ where: { stripeSessionId: sessionId }, select: { stripeDestination: true } }))?.stripeDestination ?? null;

/** Ferme une page d'acompte encore ouverte. */
export const fermerPageAcompte = async (sessionId: string) => stripe().checkout.sessions.expire(sessionId, {}, surCompte(await compteDeLaSession(sessionId)));

/**
 * Ce que Stripe dit d'une page de paiement d'acompte, inscrit au dossier.
 * Le retour du client et le webhook l'appellent tous deux, sans double effet.
 */
export async function constaterAcompte(sessionId: string, dossier?: string): Promise<{ session: Stripe.Checkout.Session; etat: "PAYE" | "BLOQUE" | null }> {
  const compte = await compteDeLaSession(sessionId);
  const session = await stripe().checkout.sessions.retrieve(sessionId, { expand: ["payment_intent"] }, surCompte(compte));
  const rdvId = dossier ?? session.metadata?.rdvId;
  const intention = typeof session.payment_intent === "object" ? session.payment_intent : null;
  if (session.payment_status === "paid") {
    if (rdvId) await enregistrerPaiement(rdvId, session.id);
    return { session, etat: "PAYE" };
  }
  if (intention?.status === "requires_capture") {
    if (rdvId) await enregistrerBlocage(rdvId, session.id, intention.id);
    return { session, etat: "BLOQUE" };
  }
  return { session, etat: null };
}

const centimes = (n: number) => n.toLocaleString("fr-FR", { style: "currency", currency: "EUR" });

/** La carte est bonne et l'acompte bloqué : la demande part aux laveurs. */
async function enregistrerBlocage(rdvId: string, sessionId: string, intentionId: string) {
  const avant = await trouverRendezVous(rdvId);
  if (!avant) return;
  const reglages = await db.reglages.findUnique({ where: { verrou: 1 }, select: { delaiAcceptationMinutes: true } });
  const reponseAvant = echeanceReponse(new Date(), avant.dateHeure, reglages?.delaiAcceptationMinutes ?? 120);
  const { count } = await db.rendezVous.updateMany({
    where: { id: rdvId, acompteStatut: "EN_ATTENTE_PAIEMENT", statut: { not: "ANNULE" } },
    data: { acompteStatut: "AUTORISE", stripeSessionId: sessionId, reponseAvant, version: { increment: 1 } },
  });
  const rdv = (await trouverRendezVous(rdvId))!;
  if (count === 0) {
    // Carte validée après l'abandon du créneau : on rend l'argent aussitôt.
    if (rdv.statut === "ANNULE" && rdv.acompteStatut === "EN_ATTENTE_PAIEMENT") {
      await stripe().paymentIntents.cancel(intentionId, {}, surCompte(await compteAcompte(rdvId)));
      await db.rendezVous.updateMany({ where: { id: rdvId, acompteStatut: "EN_ATTENTE_PAIEMENT" }, data: { acompteStatut: "LIBERE", stripeSessionId: sessionId, version: { increment: 1 } } });
      await historiserRdv(rdv, "Carte validée trop tard : créneau déjà libéré, acompte non débité.");
    }
    return;
  }
  await journaliser({ acteur: "stripe", action: "ACOMPTE_BLOQUE", entite: "RendezVous", entiteId: rdvId, details: { sessionId, acompte: rdv.acompte, reponseAvant } });
  await historiserRdv(rdv, `Acompte de ${centimes(rdv.acompte)} bloqué sur la carte, pas encore débité.`);
  await programmerReveils(rdvId, reponseAvant).catch((e) => console.error("Minuteur non programmé", rdvId, e));
  if (rdv.operateurId) {
    await encaisserAcompte(rdv);
  } else {
    await sansBloquer(() => emailDemandeRecue(rdv));
    await prevenirClientRdv(rdv, "DEMANDE");
  }
  await emailNouvelleReservation(rdv).catch((e) => console.error("Avis de réservation non envoyé", e));
  await publierReservation(rdv);
}

async function intentionDe(rdv: RendezVous) {
  const session = await stripe().checkout.sessions.retrieve(rdv.stripeSessionId!, { expand: ["payment_intent"] }, surCompte(await compteAcompte(rdv.id)));
  return session.payment_intent as Stripe.PaymentIntent;
}

/**
 * Quelqu'un s'engage à venir : l'acompte bloqué est débité.
 *
 * Un échec ne défait pas l'acceptation. Blocage perdu : le client règlera le
 * tout sur place. Stripe injoignable : rattraperRetards réessaiera.
 */
export async function encaisserAcompte(rdv: RendezVous) {
  if (rdv.acompteStatut !== "AUTORISE" || !rdv.stripeSessionId || !paiementEnLigneActif()) return;
  try {
    let intention = await intentionDe(rdv);
    if (intention.status === "requires_capture") intention = await stripe().paymentIntents.capture(intention.id, {}, { idempotencyKey: `encaisser-${intention.id}`, ...surCompte(await compteAcompte(rdv.id)) });
    if (intention.status === "succeeded") await acterEncaissement(rdv.id);
    else if (intention.status === "canceled") {
      await db.rendezVous.updateMany({ where: { id: rdv.id, acompteStatut: "AUTORISE" }, data: { acompteStatut: "LIBERE", version: { increment: 1 } } });
      await historiserRdv(rdv, "Le blocage de l'acompte avait expiré : le total est à régler sur place.");
    }
  } catch (e) {
    console.error("Stripe : acompte non encaissé", rdv.id, e);
  }
  Object.assign(rdv, await trouverRendezVous(rdv.id));
}

async function acterEncaissement(rdvId: string) {
  const { count } = await db.rendezVous.updateMany({ where: { id: rdvId, acompteStatut: "AUTORISE" }, data: { acompteStatut: "PAYE", version: { increment: 1 } } });
  if (count === 0) return;
  const rdv = (await trouverRendezVous(rdvId))!;
  if (rdv.stripeSessionId) await sansBloquer(async () => noterPart(rdvId, rdv.stripeSessionId!, await compteAcompte(rdvId)));
  await journaliser({ acteur: "stripe", action: "ACOMPTE_PAYE", entite: "RendezVous", entiteId: rdvId, details: { sessionId: rdv.stripeSessionId, acompte: rdv.acompte } });
  await historiserRdv(rdv, `Acompte de ${centimes(rdv.acompte)} débité.`);
  if (rdv.statut === "EN_ATTENTE") await changerStatut(rdv, "CONFIRME");
  // Le SMS est celui de l'affectation, qui part au même moment.
  if (rdv.statut !== "ANNULE") await emailConfirmationReservation(rdv).catch((e) => console.error("Confirmation non envoyée", e));
}

/** La demande n'aboutit pas : le blocage est levé, rien n'est débité. */
export async function libererAcompte(rdv: RendezVous) {
  if (rdv.acompteStatut !== "AUTORISE" || !rdv.stripeSessionId || !paiementEnLigneActif()) return;
  try {
    const intention = await intentionDe(rdv);
    if (intention.status === "succeeded") {
      await acterEncaissement(rdv.id);
      await historiserRdv(rdv, "Attention : acompte déjà débité au moment de l'annulation. Remboursement à vérifier dans Stripe, sur le compte qui a encaissé.");
    } else {
      if (intention.status !== "canceled") await stripe().paymentIntents.cancel(intention.id, {}, surCompte(await compteAcompte(rdv.id)));
      const { count } = await db.rendezVous.updateMany({ where: { id: rdv.id, acompteStatut: "AUTORISE" }, data: { acompteStatut: "LIBERE", version: { increment: 1 } } });
      if (count) await historiserRdv(rdv, `Acompte de ${centimes(rdv.acompte)} débloqué, jamais débité.`);
    }
  } catch (e) {
    console.error("Stripe : blocage non levé", rdv.id, e);
  }
  Object.assign(rdv, await trouverRendezVous(rdv.id));
}

// Paiement validé par Stripe : acompte payé, RDV confirmé côté client
// (SMS de confirmation, une seule fois). Idempotent : le passage à PAYE est
// une écriture conditionnelle, un seul appel (retour client ou webhook)
// peut la réaliser.
export async function enregistrerPaiement(rdvId: string, sessionId: string) {
  if ((await trouverRendezVous(rdvId))?.acompteStatut === "AUTORISE") {
    await acterEncaissement(rdvId);
    return trouverRendezVous(rdvId);
  }
  const bascule = await db.rendezVous.updateMany({
    where: { id: rdvId, acompteStatut: { not: "PAYE" } },
    data: { acompteStatut: "PAYE", stripeSessionId: sessionId, version: { increment: 1 } },
  });
  const rdv = await trouverRendezVous(rdvId);
  if (!rdv || bascule.count === 0) return rdv;
  await sansBloquer(async () => noterPart(rdvId, sessionId, await compteAcompte(rdvId)));

  await journaliser({ acteur: "stripe", action: "ACOMPTE_PAYE", entite: "RendezVous", entiteId: rdv.id, details:{ sessionId, acompte: rdv.acompte } });
  if (rdv.statut === "ANNULE") {
    // Payé après expiration du blocage : on le rétablit, à vérifier par l'équipe.
    await changerStatut(rdv, "EN_ATTENTE");
    await historiserRdv(rdv, "Payé après expiration : créneau à vérifier.");
  }
  await historiserRdv(rdv, `Acompte de ${rdv.acompte} € payé (Stripe).`);
  // L'acompte réglé vaut confirmation : sans cela le rendez-vous restait
  // « en attente » et l'opérateur ne pouvait pas démarrer sa prestation.
  if (rdv.statut === "EN_ATTENTE") await changerStatut(rdv, "CONFIRME");
  const dejaEnvoye = await db.sms.count({ where: { rendezVousId: rdv.id, motif: "CONFIRMATION_RDV" } });
  if (!dejaEnvoye) {
    await smsAuClient(rdv, await MODELES_SMS.confirmationClient(rdv), "CONFIRMATION_RDV", "site");
    await emailConfirmationReservation(rdv);
    // Même garde que la confirmation client : l'avis part une seule fois,
    // au moment où l'acompte rend la réservation réelle.
    await emailNouvelleReservation(rdv).catch((e) => console.error("Avis de réservation non envoyé", e));
    await prevenirClientRdv(rdv, "CONFIRME");
    await publierReservation(rdv);
  }
  return rdv;
}

/**
 * Où en est l'acompte d'une réservation, relu chez Stripe.
 *
 * L'application interroge au retour du paiement, quand le webhook n'est pas
 * forcément passé : seul Stripe atteste, un paiement constaté ici est
 * enregistré comme par le webhook.
 */
export async function relireAcompte(rdv: RendezVous): Promise<{ etat: "PAYE" | "A_PAYER" | "CLOS"; url: string | null }> {
  if (rdv.acompteStatut === "PAYE" || rdv.acompteStatut === "AUTORISE") return { etat: "PAYE", url: null };
  if (rdv.acompteStatut !== "EN_ATTENTE_PAIEMENT" || !rdv.stripeSessionId || !paiementEnLigneActif()) return { etat: "CLOS", url: null };
  const { session, etat } = await constaterAcompte(rdv.stripeSessionId, rdv.id);
  if (etat) return { etat: "PAYE", url: null };
  return session.status === "open" && rdv.statut !== "ANNULE" ? { etat: "A_PAYER", url: session.url } : { etat: "CLOS", url: null };
}

/** Le client renonce avant d'avoir payé. Faux si le paiement est parti entre-temps. */
export async function abandonnerReservation(rdv: RendezVous): Promise<boolean> {
  if ((await relireAcompte(rdv)).etat === "PAYE") return false;
  if (rdv.stripeSessionId) {
    // La session est fermée AVANT de rendre le créneau : encore ouverte, elle
    // laisserait payer une réservation annulée.
    try {
      await fermerPageAcompte(rdv.stripeSessionId);
    } catch {
      const relue = await stripe().checkout.sessions.retrieve(rdv.stripeSessionId, {}, surCompte(await compteAcompte(rdv.id)));
      if (relue.status !== "expired") return false;
    }
  }
  await libererReservation(rdv.id, "Annulé par le client avant paiement : créneau libéré.");
  return true;
}

// Paiement abandonné ou expiré : le créneau est libéré (jamais si payé).
export async function libererReservation(rdvId: string, raison: string) {
  const rdv = await trouverRendezVous(rdvId);
  if (!rdv || rdv.acompteStatut !== "EN_ATTENTE_PAIEMENT" || rdv.statut === "ANNULE") return;
  await changerStatut(rdv, "ANNULE");
  await historiserRdv(rdv, raison);
}

// Filet de sécurité sans webhook : libère les créneaux bloqués depuis plus
// longtemps que la session Stripe.
export async function libererReservationsExpirees() {
  const limite = new Date(Date.now() - (DUREE_BLOCAGE_MINUTES + 5) * 60000);
  const expirees = await db.rendezVous.findMany({
      where: { acompteStatut: "EN_ATTENTE_PAIEMENT", statut: { not: "ANNULE" }, createdAt: { lt: limite } },
    });
    for (const r of expirees.map(versRdv)) {
      await libererReservation(r.id, "Paiement non finalisé dans les 30 minutes : créneau libéré.").catch((e) =>
        console.error("Libération de réservation expirée en échec", r.id, e)
      );
    }
}

// ---------------------------------------------------------------------------
// Acompte d'un devis accepté (page publique /devis/[token])
// ---------------------------------------------------------------------------

export async function creerSessionPaiementDevis(devis: Devis, origine: string) {
  const pack = devis.packId ? await db.pack.findUnique({ where: { id: devis.packId } }) : null;
  return stripe().checkout.sessions.create({
    mode: "payment",
    locale: "fr",
    client_reference_id: devis.id,
    customer_email: devis.emailClient ?? undefined,
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: "eur",
          unit_amount: Math.round(devis.acompte * 100),
          product_data: {
            name: `Acompte 10 % — devis X Detailing${pack ? ` (${pack.nom})` : ""}`,
            description: `Total du devis ${devis.prixTotal} €`,
          },
        },
      },
    ],
    metadata: { type: "devis", devisId: devis.id },
    success_url: `${origine}/devis/${devis.token}?paiement=reussi&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origine}/devis/${devis.token}?paiement=annule`,
  });
}

// Acompte du devis validé par Stripe. Idempotent (écriture conditionnelle).
export async function enregistrerPaiementDevis(devisId: string, sessionId: string) {
  const bascule = await db.devis.updateMany({
    where: { id: devisId, statut: "ACCEPTE" },
    data: { statut: "ACOMPTE_PAYE", acomptePayeAt: new Date() },
  });
  if (bascule.count === 0) return;
  const devis = await db.devis.findUniqueOrThrow({ where: { id: devisId } });
  await historiserDevis({ id: devis.id, historique: [] }, `Acompte de ${devis.acompte.toNumber()} € payé (Stripe)— prêt pour le rendez-vous.`);
  await journaliser({ acteur: "stripe", action: "ACOMPTE_DEVIS_PAYE", entite: "Devis", entiteId: devisId, details: { sessionId } });
  // Sous la garde d'idempotence (bascule.count === 0 plus haut) : le retour
  // du client et le webhook Stripe arrivent souvent ensemble, l'avis ne part
  // qu'une fois.
  await emailAcompteDevisPaye(versDevis(devis)).catch((e) =>
    console.error("Avis d'acompte de devis non envoyé", e)
  );
  await annoncerDevis(versDevis(devis), true);
}

// Retour du client sur /devis/[token] après Stripe : la session est relue
// chez Stripe, seul payment_status === "paid" valide l'acompte.
export async function verifierRetourPaiementDevis(devisId: string, sessionId: string) {
  if (!paiementEnLigneActif() || !/^cs_[A-Za-z0-9_]+$/.test(sessionId)) return false;
  try {
    const session = await stripe().checkout.sessions.retrieve(sessionId);
    if (session.payment_status !== "paid" || session.metadata?.devisId !== devisId) return false;
    await enregistrerPaiementDevis(devisId, session.id);
    return true;
  } catch {
    return false;
  }
}

/**
 * Lien de paiement du solde, à l'issue de la prestation.
 *
 * Jusqu'ici l'étape n'envoyait rien : elle posait une date et inscrivait
 * « SMS simulé » à l'historique, puis l'opérateur devait cliquer « paiement
 * confirmé » sans qu'aucun paiement ait eu lieu. Le client repartait sans
 * avoir réglé, et le dossier se clôturait comme s'il l'avait fait.
 *
 * Le solde est ce qui reste après l'acompte réellement encaissé : un
 * acompte annoncé mais non payé en ligne reste dû, et doit donc figurer
 * dans le montant demandé.
 */
export function soldeDu(rdv: RendezVous) {
  const acompteRegle = rdv.acompteStatut === "PAYE" ? rdv.acompte : 0;
  return Math.round((rdv.prixTotal - acompteRegle) * 100) / 100;
}

export async function creerSessionPaiementSolde(
  rdv: RendezVous,
  origine: string,
  email: string | null,
  retour?: { reussi: string; annule: string }
) {
  const pack = await db.pack.findUnique({ where: { id: rdv.packId } });
  const montant = soldeDu(rdv);
  const vers = rdv.licencieId && !rdv.entrepriseId ? await repartition(rdv.licencieId, montant, rdv.prixTotal, rdv.partPrelevee, true) : null;
  // L'argent d'un licencié ne transite pas par X Detailing : il encaisse sur place.
  if (rdv.licencieId && !rdv.entrepriseId && !vers) throw new Error("Compte Stripe du licencié indisponible");
  return stripe().checkout.sessions.create({
    mode: "payment",
    locale: "fr",
    client_reference_id: rdv.id,
    customer_email: email ?? undefined,
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: "eur",
          unit_amount: Math.round(montant * 100),
          product_data: {
            name: `Solde de votre prestation${pack ? ` — ${pack.nom}` : ""}`,
            description:
              rdv.acompteStatut === "PAYE"
                ? `Total ${rdv.prixTotal} € dont acompte de ${rdv.acompte} € déjà réglé`
                : `Total de la prestation ${rdv.prixTotal} €`,
          },
        },
      },
    ],
    metadata: { type: "solde", rdvId: rdv.id },
    ...(vers && { payment_intent_data: partRetenue(vers) }),
    // Ouverte depuis l'application, devant l'opérateur : elle ne doit pas
    // rester payable une fois le solde encaissé autrement (minimum de Stripe).
    ...(retour && { expires_at: Math.floor(Date.now() / 1000) + DUREE_BLOCAGE_MINUTES * 60 }),
    success_url: retour?.reussi ?? `${origine}/suivi/${rdv.suiviToken}?paiement=reussi`,
    cancel_url: retour?.annule ?? `${origine}/suivi/${rdv.suiviToken}?paiement=annule`,
  }, surCompte(vers?.destination));
}

/**
 * Solde réglé par carte : le dossier se clôture tout seul.
 *
 * C'est Stripe qui atteste du paiement, pas un clic. L'opérateur n'a donc
 * plus à confirmer un encaissement qu'il ne peut pas vérifier depuis son
 * téléphone.
 */
export async function enregistrerPaiementSolde(rdvId: string, sessionId: string) {
  const rdv = await trouverRendezVous(rdvId);
  if (!rdv) return rdv;
  // Le webhook et le retour du client annoncent le même paiement.
  const connu = await db.journalAudit.count({
    where: { entite: "RendezVous", entiteId: rdv.id, action: { in: ["SOLDE_PAYE", "SOLDE_PAYE_EN_TROP"] }, details: { path: ["sessionId"], equals: sessionId } },
  });
  if (connu > 0) return rdv;
  // Encaissé sur place pendant que le client payait en ligne : l'argent est
  // arrivé deux fois. Le dossier reste clos, mais il doit le dire.
  if (rdv.paiementConfirmeAt) {
    await journaliser({ acteur: "stripe", action: "SOLDE_PAYE_EN_TROP", entite: "RendezVous", entiteId: rdv.id, details: { sessionId } });
    await historiserRdv(rdv, "Attention : solde payé aussi par carte (Stripe), alors que le dossier était déjà encaissé. Remboursement à vérifier dans Stripe, sur le compte qui a encaissé.");
    return trouverRendezVous(rdvId);
  }
  if (rdv.statut !== "PAIEMENT") return rdv;

  await journaliser({ acteur: "stripe", action: "SOLDE_PAYE", entite: "RendezVous", entiteId: rdv.id, details: { sessionId, montant: soldeDu(rdv) } });
  await historiserRdv(rdv, `Solde de ${soldeDu(rdv)} € payé par carte (Stripe).`);
  await sansBloquer(async () => noterPart(rdv.id, sessionId, await compteSolde(rdv.id)));
  const resultat = await appliquerActionWorkflow(rdv, { type: "CONFIRMER_PAIEMENT" });
  if (resultat.ok) {
    await emailFacture(await trouverRendezVous(rdvId) ?? rdv);
    await prevenirOperateurRdv(rdv, "SOLDE_PAYE");
    await prevenirClientRdv(rdv, "TERMINE");
  }
  return trouverRendezVous(rdvId);
}

/**
 * Retour du client dans l'application : la session est relue chez Stripe,
 * sans attendre le webhook. Lui ou cet appel, un seul clôture le dossier.
 */
export async function verifierSolde(sessionId: string, rdvId?: string) {
  if (!paiementEnLigneActif() || !/^cs_[A-Za-z0-9_]+$/.test(sessionId)) return;
  const compte = rdvId ? await compteSolde(rdvId) : null;
  const session = await stripe().checkout.sessions.retrieve(sessionId, {}, surCompte(compte));
  // Un licencié est maître de son compte : ses paiements ne valent que pour lui.
  if (compte && session.metadata?.rdvId !== rdvId) return;
  if (session.payment_status === "paid" && session.metadata?.type === "solde" && session.metadata.rdvId) {
    await enregistrerPaiementSolde(session.metadata.rdvId, session.id);
  }
}
