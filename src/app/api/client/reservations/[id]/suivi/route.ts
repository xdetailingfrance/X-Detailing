import { NextResponse } from "next/server";
import { compteClient, suiviClient } from "@/lib/espaceClient";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const compte = await compteClient();
  if (!compte) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  const suivi = await suiviClient(compte, (await params).id);
  return suivi
    ? NextResponse.json(suivi, { headers: { "Cache-Control": "no-store" } })
    : NextResponse.json({ error: "Réservation introuvable" }, { status: 404 });
}
