import { NextResponse } from "next/server";
import { compteClient } from "@/lib/espaceClient";
import { reserverEnLigne } from "@/lib/reservationEnLigne";

// Réservation d'un particulier connecté : le parcours du site, avec les
// coordonnées de son compte.
export async function POST(request: Request) {
  const compte = await compteClient();
  if (!compte) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  const body = await request.json().catch(() => null);
  if (!body) return NextResponse.json({ error: "Requête invalide" }, { status: 400 });
  const { statut, corps } = await reserverEnLigne(body, new URL(request.url).origin, compte);
  return NextResponse.json(corps, { status: statut });
}
