import { NextResponse } from "next/server";
import { inscrireAppareil, JETON_VALIDE, retirerAppareil } from "@/lib/push";
import { getSession } from "@/lib/session";

async function lire(request: Request) {
  const corps = await request.json().catch(() => null);
  return {
    jeton: typeof corps?.jeton === "string" && JETON_VALIDE.test(corps.jeton) ? (corps.jeton as string) : null,
    plateforme: corps?.plateforme === "android" ? ("android" as const) : ("ios" as const),
  };
}

// Ce téléphone reçoit désormais les notifications du compte connecté.
export async function POST(request: Request) {
  const session = await getSession();
  if (!session?.mobile) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  const { jeton, plateforme } = await lire(request);
  if (!jeton) return NextResponse.json({ error: "Appareil non reconnu" }, { status: 400 });
  await inscrireAppareil(session.sub, jeton, plateforme);
  return NextResponse.json({ ok: true });
}

// Sans session, exprès : elle a pu expirer avant, et un téléphone déconnecté
// ne doit plus rien afficher. Connaître le jeton suffit à le faire taire.
export async function DELETE(request: Request) {
  const { jeton } = await lire(request);
  if (jeton) await retirerAppareil(jeton);
  return NextResponse.json({ ok: true });
}
