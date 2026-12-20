import { NextResponse } from "next/server";
import { envoyerAccesLaveur } from "@/lib/accesLaveur";
import { getSession } from "@/lib/session";

/** Ouvrir un compte à quelqu'un est une décision de la direction, pas du planning. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  if (session.role !== "OWNER") return NextResponse.json({ error: "Seule la direction ouvre un accès." }, { status: 403 });
  const corps = await request.json().catch(() => null);
  const resultat = await envoyerAccesLaveur((await params).id, String(corps?.email ?? ""), session);
  return resultat.ok ? NextResponse.json(resultat.valeur) : NextResponse.json({ error: resultat.erreur }, { status: 400 });
}
