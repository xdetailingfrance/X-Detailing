/**
 * Stripe Connect : le compte Stripe de chaque licencié.
 *
 * Le client paie directement le licencié, sur son compte. Stripe verse au
 * passage la part de X Detailing (`application_fee_amount`), seule somme qui
 * entre chez elle. Frais Stripe, remboursements et contestations sont au
 * licencié ; ses impayés envers Stripe ne reviennent pas à X Detailing.
 *
 * Le licencié donne son identité et son IBAN à Stripe, jamais à X Detailing.
 */
import Stripe from "stripe";
import { journaliser } from "@/lib/audit";
import { lireReglages, tauxApplicable } from "@/lib/commission";
import { db } from "@/lib/db";
import { connectActif, stripe, surCompte } from "@/lib/stripe";

export { connectActif };

const centimes = (n: number) => Math.round(n * 100);

/** Lien d'inscription Stripe, à usage unique et valable quelques minutes. */
export async function lienInscription(licencieId: string, origine: string): Promise<string> {
  const l = await db.licencie.findUniqueOrThrow({ where: { id: licencieId } });
  let compte = l.stripeCompteId;
  if (!compte) {
    const cree = await stripe().accounts.create(
      {
        country: "FR",
        email: l.email,
        business_type: l.statutJuridique === "SOCIETE" ? "company" : "individual",
        // Un vrai compte Stripe à lui : il paie ses frais et Stripe, pas
        // X Detailing, porte le risque d'un solde négatif.
        controller: { fees: { payer: "account" }, losses: { payments: "stripe" }, stripe_dashboard: { type: "full" } },
        capabilities: { card_payments: { requested: true }, transfers: { requested: true } },
        metadata: { licencieId },
      },
      { idempotencyKey: `compte-${licencieId}` }
    );
    compte = cree.id;
    await db.licencie.update({ where: { id: licencieId }, data: { stripeCompteId: compte } });
  }
  const lien = await stripe().accountLinks.create({
    account: compte,
    type: "account_onboarding",
    refresh_url: `${origine}/licence/stripe?etat=expire`,
    return_url: `${origine}/licence/stripe?etat=retour`,
  });
  return lien.url;
}

/** Relit chez Stripe si le compte encaisse et reçoit ses virements. */
export async function relireCompte(licencieId: string): Promise<boolean> {
  const l = await db.licencie.findUniqueOrThrow({ where: { id: licencieId } });
  if (!l.stripeCompteId || !connectActif()) return l.stripePret;
  try {
    // Compte fermé, ou X Detailing déconnectée par le licencié : plus rien n'y
    // serait encaissé. Une simple panne de Stripe, elle, ne change rien.
    const compte = await stripe().accounts.retrieve(l.stripeCompteId).catch((e) => {
      if (e instanceof Stripe.errors.StripePermissionError) return { charges_enabled: false, payouts_enabled: false };
      throw e;
    });
    const pret = compte.charges_enabled === true && compte.payouts_enabled === true;
    if (pret !== l.stripePret) {
      await db.licencie.update({ where: { id: licencieId }, data: { stripePret: pret } });
      await journaliser({ acteur: "stripe", action: pret ? "LICENCIE_STRIPE_PRET" : "LICENCIE_STRIPE_BLOQUE", entite: "Licencie", entiteId: licencieId });
    }
    return pret;
  } catch (e) {
    console.error("Stripe : compte du licencié illisible", licencieId, e);
    return l.stripePret;
  }
}

type Encaissement = { destination: string; part: number };

/**
 * Où va ce paiement, et ce que X Detailing garde. Null : il lui revient en
 * entier. Au solde, la part est celle qui reste due sur le prix final, pour que
 * les arrondis et les ajustements tombent juste. Stripe la veut plus petite que
 * le paiement : un éventuel reliquat passe sur la facture du mois.
 */
export async function repartition(licencieId: string, montant: number, prixTotal: number, partPrelevee: number, solde: boolean): Promise<Encaissement | null> {
  const [l, reglages] = await Promise.all([db.licencie.findUnique({ where: { id: licencieId }, include: { operateur: true } }), lireReglages()]);
  if (!l?.stripeCompteId || !l.stripePret || !l.operateur || !connectActif()) return null;
  const taux = tauxApplicable({ sousLicence: l.operateur.sousLicence, tauxCommission: l.operateur.tauxCommission.toNumber(), licencie: true }, reglages);
  const due = solde ? Math.round(prixTotal * taux * 100) / 100 - partPrelevee : montant * taux;
  return { destination: l.stripeCompteId, part: Math.max(0, Math.min(Math.round(due * 100), centimes(montant) - 1)) / 100 };
}

/** La part de X Detailing, retenue par Stripe sur le paiement du licencié. */
export const partRetenue = (e: Encaissement | null): Pick<Stripe.Checkout.SessionCreateParams.PaymentIntentData, "application_fee_amount"> =>
  e && e.part > 0 ? { application_fee_amount: centimes(e.part) } : {};

/** Le compte qui tient l'acompte d'un rendez-vous ; null : X Detailing. */
export const compteAcompte = async (rdvId: string) => (await db.rendezVous.findUnique({ where: { id: rdvId }, select: { stripeDestination: true } }))?.stripeDestination ?? null;

/** Le compte qui encaisse le solde. Les sociétés paient toujours X Detailing. */
export async function compteSolde(rdvId: string) {
  const rdv = await db.rendezVous.findUnique({ where: { id: rdvId }, select: { entrepriseId: true, licencie: { select: { stripeCompteId: true } } } });
  return rdv && !rdv.entrepriseId ? (rdv.licencie?.stripeCompteId ?? null) : null;
}

/** Ce que Stripe a réellement retenu sur ce paiement, ajouté au dossier. */
export async function noterPart(rdvId: string, sessionId: string, compte: string | null) {
  if (!compte) return;
  const session = await stripe().checkout.sessions.retrieve(sessionId, { expand: ["payment_intent"] }, surCompte(compte));
  const retenu = (session.payment_intent as Stripe.PaymentIntent | null)?.application_fee_amount ?? 0;
  if (retenu > 0) await db.rendezVous.update({ where: { id: rdvId }, data: { partPrelevee: { increment: retenu / 100 } } });
}
