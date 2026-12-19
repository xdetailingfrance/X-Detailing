import { NextResponse } from "next/server";
import { noterPrestation } from "@/lib/noteClient";
import { rendezVousParToken } from "@/lib/workflow";

// Endpoint public (jeton non deviné, voir /suivi/[token]) : le client note
// sa prestation une seule fois, uniquement une fois le RDV clôturé.
export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const rdv = await rendezVousParToken(token);
  if (!rdv) return NextResponse.json({ error: "introuvable" }, { status: 404 });
  const body = await request.json().catch(() => null);
  const resultat = await noterPrestation(rdv, body?.note);
  return resultat.ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: resultat.error }, { status: resultat.status });
}
