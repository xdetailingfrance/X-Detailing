import { NextResponse } from "next/server";
import { camionsDisponibles } from "@/lib/laveursDisponibles";
import { limiteur } from "@/lib/limite";

const tropDAppels = limiteur(60, 60_000);

// Camions prêts à intervenir, pour l'accueil de l'application. Public.
export async function GET(request: Request) {
  if (tropDAppels(request)) return NextResponse.json({ error: "Trop de demandes. Patientez un instant." }, { status: 429 });
  return NextResponse.json(await camionsDisponibles());
}
