import { NextResponse } from "next/server";
import { compteSolde } from "@/lib/connect";
import { db } from "@/lib/db";
import { constaterAcompte, enregistrerPaiementSolde, libererReservation } from "@/lib/paiement";
import { connectActif, stripe } from "@/lib/stripe";

/**
 * Paiements encaissés sur les comptes des licenciés. À déclarer dans Stripe
 * comme second webhook, « Événements de : comptes connectés », avec les mêmes
 * trois événements que le premier. Signature : STRIPE_WEBHOOK_SECRET_CONNECT.
 *
 * Un licencié est maître de son compte et peut y créer un paiement portant les
 * références qu'il veut. Un événement ne vaut donc que pour un lavage dont
 * l'argent va précisément à ce compte, et jamais pour un devis.
 */
export async function POST(request: Request) {
  if (!connectActif()) return NextResponse.json({ error: "Webhook non configuré" }, { status: 503 });
  const corps = await request.text();
  let evenement;
  try {
    evenement = await stripe().webhooks.constructEventAsync(corps, request.headers.get("stripe-signature") ?? "", process.env.STRIPE_WEBHOOK_SECRET_CONNECT!);
  } catch {
    return NextResponse.json({ error: "Signature invalide" }, { status: 400 });
  }
  const recu = NextResponse.json({ recu: true });
  // Stripe envoie ici les essais des comptes connectés en plus du réel.
  if (!evenement.account || (evenement.livemode === false && /^[sr]k_live_/.test(process.env.STRIPE_SECRET_KEY!))) return recu;
  if (evenement.type !== "checkout.session.completed" && evenement.type !== "checkout.session.async_payment_succeeded" && evenement.type !== "checkout.session.expired") return recu;

  const session = evenement.data.object;
  const rdvId = session.metadata?.rdvId;
  if (!rdvId) return recu;
  if (session.metadata?.type === "solde") {
    if (evenement.type !== "checkout.session.expired" && session.payment_status === "paid" && (await compteSolde(rdvId)) === evenement.account) await enregistrerPaiementSolde(rdvId, session.id);
    return recu;
  }
  const attendu = await db.rendezVous.count({ where: { id: rdvId, stripeDestination: evenement.account, stripeSessionId: session.id } });
  if (attendu === 0) return recu;
  if (evenement.type === "checkout.session.expired") await libererReservation(rdvId, "Paiement non finalisé (session Stripe expirée) : créneau libéré.");
  else await constaterAcompte(session.id);
  return recu;
}
