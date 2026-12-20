import Stripe from "stripe";

export function paiementEnLigneActif() {
  return Boolean(process.env.STRIPE_SECRET_KEY);
}

/**
 * Les licenciés encaissent sur leur propre compte Stripe. Fermé tant que
 * STRIPE_CONNECT ne vaut pas « 1 » ou que leur webhook n'est pas déclaré : un
 * solde payé depuis le lien de suivi ne serait jamais constaté.
 */
export const connectActif = () => paiementEnLigneActif() && process.env.STRIPE_CONNECT === "1" && Boolean(process.env.STRIPE_WEBHOOK_SECRET_CONNECT);

/** Adresse un appel au compte d'un licencié ; à X Detailing sans compte. */
export const surCompte = (compte: string | null | undefined): Stripe.RequestOptions | undefined => (compte ? { stripeAccount: compte } : undefined);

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
