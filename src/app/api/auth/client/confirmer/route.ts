import { NextResponse } from "next/server";
import { confirmerInscription } from "@/lib/comptesClient";
import { limiteur } from "@/lib/limite";
import { jetonMobile } from "@/lib/sessionMobile";

const trop = limiteur(30, 3600000);

// Le code vaut connexion : la personne vient de prouver que l'adresse est la sienne.
export async function POST(request: Request) {
  if (trop(request)) return NextResponse.json({ error: "Trop de demandes. Réessayez plus tard." }, { status: 429 });
  const resultat = await confirmerInscription(await request.json().catch(() => null));
  if (!resultat.ok) return NextResponse.json({ error: resultat.error }, { status: resultat.status });
  return NextResponse.json({ jeton: await jetonMobile(resultat.valeur) }, { status: 201, headers: { "Cache-Control": "no-store" } });
}
