// Paiement de l'acompte des réservations en ligne avec Stripe Checkout.
//
// Actif dès que STRIPE_SECRET_KEY est défini. Rien n'est jamais simulé :
// une réservation n'est confirmée (SMS, écran final) qu'après que Stripe a
// validé le paiement — au retour du client (vérification de la session
// côté serveur) ou par le webhook checkout.session.completed.
//
// En attendant le paiement, le RDV bloque son créneau 30 minutes (durée de
// vie de la session Stripe) ; au-delà, ou si le client annule, il est
// annulé et le créneau libéré.
import Stripe from "stripe";
import type { Devis, RendezVous } from "@/lib/types";
import { db, enregistrerRdv, historiserDevis, historiserRdv, versDevis, versRdv } from "@/lib/db";
import { annoncerDevis, prevenirClientRdv, prevenirOperateurRdv } from "@/lib/notificationsRdv";
import { publierReservation } from "@/lib/alertes";
import { changerStatut, trouverRendezVous } from "@/lib/rendezVous";
import { appliquerActionWorkflow } from "@/lib/workflow";
import { emailAcompteDevisPaye, emailConfirmationReservation, emailFacture, emailNouvelleReservation } from "@/lib/email";
import { MODELES_SMS, smsAuClient } from "@/lib/sms";
import { journaliser } from "@/lib/audit";

export const DUREE_BLOCAGE_MINUTES = 30;

export function paiementEnLigneActif() {
  return Boolean(process.env.STRIPE_SECRET_KEY);
}

let client: Stripe | null = null;
export function stripe() {
  if (!client) {
    // STRIPE_API_HOST : uniquement pour pointer vers stripe-mock en test.
    const hote = process.env.STRIPE_API_HOST ? new URL(process.env.STRIPE_API_HOST) : null;
    client = new Stripe(process.env.STRIPE_SECRET_KEY!, {
      ...(hote
        ? { host: hote.hostname, port: hote.port, protocol: hote.protocol.replace(":", "") as "http" | "https" }
        : {}),
    });
  }
  return client;
}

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
    success_url: params.retour?.reussi ?? `${params.origine}/?paiement=reussi&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: params.retour?.annule ?? `${params.origine}/?paiement=annule&session_id={CHECKOUT_SESSION_ID}`,
  });
  rdv.stripeSessionId = session.id;
  rdv.acompteStatut = "EN_ATTENTE_PAIEMENT";
  await enregistrerRdv(rdv);
  await historiserRdv(rdv, "En attente du paiement de l'acompte (Stripe).");
  return session;
}

// Paiement validé par Stripe : acompte payé, RDV confirmé côté client
// (SMS de confirmation, une seule fois). Idempotent : le passage à PAYE est
// une écriture conditionnelle, un seul appel (retour client ou webhook)
// peut la réaliser.
export async function enregistrerPaiement(rdvId: string, sessionId: string) {
  const bascule = await db.rendezVous.updateMany({
    where: { id: rdvId, acompteStatut: { not: "PAYE" } },
    data: { acompteStatut: "PAYE", stripeSessionId: sessionId, version: { increment: 1 } },
  });
  const rdv = await trouverRendezVous(rdvId);
  if (!rdv || bascule.count === 0) return rdv;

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
  if (rdv.acompteStatut === "PAYE") return { etat: "PAYE", url: null };
  if (rdv.acompteStatut !== "EN_ATTENTE_PAIEMENT" || !rdv.stripeSessionId || !paiementEnLigneActif()) return { etat: "CLOS", url: null };
  const session = await stripe().checkout.sessions.retrieve(rdv.stripeSessionId);
  if (session.payment_status === "paid") {
    await enregistrerPaiement(rdv.id, session.id);
    return { etat: "PAYE", url: null };
  }
  return session.status === "open" && rdv.statut !== "ANNULE" ? { etat: "A_PAYER", url: session.url } : { etat: "CLOS", url: null };
}

/** Le client renonce avant d'avoir payé. Faux si le paiement est parti entre-temps. */
export async function abandonnerReservation(rdv: RendezVous): Promise<boolean> {
  if ((await relireAcompte(rdv)).etat === "PAYE") return false;
  if (rdv.stripeSessionId) {
    // La session est fermée AVANT de rendre le créneau : encore ouverte, elle
    // laisserait payer une réservation annulée.
    try {
      await stripe().checkout.sessions.expire(rdv.stripeSessionId);
    } catch {
      const relue = await stripe().checkout.sessions.retrieve(rdv.stripeSessionId);
      if (relue.status !== "expired") return false;
    }
  }
  await libererReservation(rdv.id, "Annulé par le client avant paiement : créneau libéré.");
  return true;
}

// Paiement abandonné ou expiré : le créneau est libéré (jamais si payé).
export async function libererReservation(rdvId: string, raison: string) {
  const rdv = await trouverRendezVous(rdvId);
  if (!rdv || rdv.acompteStatut === "PAYE" || rdv.statut === "ANNULE") return;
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
  const pack = await db.pack.findUnique({ where: { id: devis.packId } });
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
    // Ouverte depuis l'application, devant l'opérateur : elle ne doit pas
    // rester payable une fois le solde encaissé autrement (minimum de Stripe).
    ...(retour && { expires_at: Math.floor(Date.now() / 1000) + DUREE_BLOCAGE_MINUTES * 60 }),
    success_url: retour?.reussi ?? `${origine}/suivi/${rdv.suiviToken}?paiement=reussi`,
    cancel_url: retour?.annule ?? `${origine}/suivi/${rdv.suiviToken}?paiement=annule`,
  });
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
    await historiserRdv(rdv, "Attention : solde payé aussi par carte (Stripe), alors que le dossier était déjà encaissé. Remboursement à vérifier dans Stripe.");
    return trouverRendezVous(rdvId);
  }
  if (rdv.statut !== "PAIEMENT") return rdv;

  await journaliser({ acteur: "stripe", action: "SOLDE_PAYE", entite: "RendezVous", entiteId: rdv.id, details: { sessionId, montant: soldeDu(rdv) } });
  await historiserRdv(rdv, `Solde de ${soldeDu(rdv)} € payé par carte (Stripe).`);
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
export async function verifierSolde(sessionId: string) {
  if (!paiementEnLigneActif() || !/^cs_[A-Za-z0-9_]+$/.test(sessionId)) return;
  const session = await stripe().checkout.sessions.retrieve(sessionId);
  if (session.payment_status === "paid" && session.metadata?.type === "solde" && session.metadata.rdvId) {
    await enregistrerPaiementSolde(session.metadata.rdvId, session.id);
  }
}
