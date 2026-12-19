import { NextResponse } from "next/server";
import { rendezVousAvecRelations } from "@/lib/queries";
import { trajetEnCours } from "@/lib/suiviTrajet";
import { rendezVousParToken } from "@/lib/workflow";

/**
 * Où en est l'opérateur, pour le client qui détient le jeton de suivi.
 *
 * Ne renvoie que ce qui le concerne : la position, la distance et le temps
 * restants. Jamais l'identité de l'opérateur, jamais ses autres rendez-vous.
 * Rien n'est exposé hors trajet.
 */
export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const base = await rendezVousParToken(token);
  if (!base) return NextResponse.json({ error: "introuvable" }, { status: 404 });
  const rdv = await rendezVousAvecRelations(base.id);
  const trajet = rdv && (await trajetEnCours(rdv, rdv.adresse));
  if (!trajet) return NextResponse.json({ enRoute: false });
  const { latitude, longitude, positionAt, distanceKm, minutes } = trajet;
  return NextResponse.json({ enRoute: true, latitude, longitude, positionAt, distanceKm, minutes });
}
