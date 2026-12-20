import { NextResponse } from "next/server";
import { creerAcces } from "@/lib/licencies";
import { limiteur } from "@/lib/limite";

const tropDAppels = limiteur(10, 10 * 60000);

/** Le licencié accepté choisit son mot de passe, au bout d'un lien à usage unique. */
export async function POST(request: Request) {
  if (tropDAppels(request)) return NextResponse.json({ error: "Trop d'essais. Patientez quelques minutes." }, { status: 429 });
  const corps = await request.json().catch(() => null);
  const resultat = await creerAcces(String(corps?.jeton ?? ""), String(corps?.motDePasse ?? ""));
  return resultat.ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: resultat.erreur }, { status: 400 });
}
