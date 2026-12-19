import { NextResponse } from "next/server";
import { DEPART } from "@/lib/deplacement";
import { proposerAdresses } from "@/lib/geo";
import { limiteur } from "@/lib/limite";

const tropDAppels = limiteur(60, 60_000);

// Adresses proposées pendant la saisie, dans l'application. Public, comme la
// réservation ; relayé ici pour que le téléphone ne parle qu'à notre serveur.
export async function GET(request: Request) {
  if (tropDAppels(request)) return NextResponse.json({ error: "Trop de demandes. Patientez un instant." }, { status: 429 });
  const q = (new URL(request.url).searchParams.get("q") ?? "").trim().slice(0, 160);
  if (q.length < 4) return NextResponse.json({ adresses: [] });
  const adresses = await proposerAdresses(q, DEPART);
  if (!adresses) return NextResponse.json({ error: "Recherche d'adresse indisponible." }, { status: 503 });
  return NextResponse.json({ adresses });
}
