import { NextResponse } from "next/server";
import { compteClient, noterLavage } from "@/lib/espaceClient";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const compte = await compteClient();
  if (!compte) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  const corps = await request.json().catch(() => null);
  const resultat = await noterLavage(compte, (await params).id, corps?.note);
  return resultat.ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: resultat.error }, { status: resultat.status });
}
