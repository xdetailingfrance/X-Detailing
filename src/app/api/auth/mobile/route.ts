import { NextResponse } from "next/server";
import { identifier } from "@/lib/identification";
import { jetonMobile } from "@/lib/sessionMobile";

// Connexion de l'application mobile : mêmes contrôles que le site, mais le
// jeton est rendu dans la réponse. L'appli le range dans le trousseau du
// téléphone et le renvoie en en-tête.
export async function POST(request: Request) {
  const resultat = await identifier(await request.json().catch(() => null));
  if (!resultat.ok) return NextResponse.json({ error: resultat.error }, { status: resultat.status });
  return NextResponse.json(
    { jeton: await jetonMobile(resultat.utilisateur) },
    { headers: { "Cache-Control": "no-store" } }
  );
}
