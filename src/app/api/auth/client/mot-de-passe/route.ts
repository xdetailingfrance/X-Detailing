import { NextResponse } from "next/server";
import { DUREE_CODE_MINUTES, demanderNouveauMotDePasse } from "@/lib/comptesClient";
import { limiteur } from "@/lib/limite";

const trop = limiteur(10, 3600000);

// La réponse est la même que l'adresse ait déjà un compte ou non.
export async function POST(request: Request) {
  if (trop(request)) return NextResponse.json({ error: "Trop de demandes. Réessayez plus tard." }, { status: 429 });
  const resultat = await demanderNouveauMotDePasse(await request.json().catch(() => null));
  if (!resultat.ok) return NextResponse.json({ error: resultat.error }, { status: resultat.status });
  return NextResponse.json({ envoye: true, minutes: DUREE_CODE_MINUTES });
}
