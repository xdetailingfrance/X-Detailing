import { NextResponse } from "next/server";
import { creerAccesLaveur, laveurParJeton } from "@/lib/accesLaveur";
import { creerAcces } from "@/lib/licencies";
import { limiteur } from "@/lib/limite";

const tropDAppels = limiteur(10, 10 * 60000);

/** Le licencié accepté, ou le laveur de l'équipe, choisit son mot de passe, au bout d'un lien à usage unique. */
export async function POST(request: Request) {
  if (tropDAppels(request)) return NextResponse.json({ error: "Trop d'essais. Patientez quelques minutes." }, { status: 429 });
  const corps = await request.json().catch(() => null);
  const jeton = String(corps?.jeton ?? ""), motDePasse = String(corps?.motDePasse ?? "");
  const resultat = await ((await laveurParJeton(jeton)) ? creerAccesLaveur : creerAcces)(jeton, motDePasse);
  return resultat.ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: resultat.erreur }, { status: 400 });
}
