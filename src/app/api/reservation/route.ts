import { NextResponse } from "next/server";
import { reserverEnLigne } from "@/lib/reservationEnLigne";

// Réservation depuis la page d'accueil, sans compte. Le parcours lui-même est
// dans src/lib/reservationEnLigne.ts, partagé avec l'application.
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  if (!body) return NextResponse.json({ error: "Requête invalide" }, { status: 400 });

  // Champ piège invisible : rempli seulement par les robots.
  if (typeof body.site === "string" && body.site.trim()) {
    return NextResponse.json({ error: "Requête refusée" }, { status: 400 });
  }
  const { statut, corps } = await reserverEnLigne(body, new URL(request.url).origin);
  return NextResponse.json(corps, { status: statut });
}
