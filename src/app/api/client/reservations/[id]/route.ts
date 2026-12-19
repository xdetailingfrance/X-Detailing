import { NextResponse } from "next/server";
import { annulerAvantPaiement, compteClient, detailClient } from "@/lib/espaceClient";

type Contexte = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Contexte) {
  const compte = await compteClient();
  if (!compte) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  const rdv = await detailClient(compte, (await params).id);
  return rdv ? NextResponse.json(rdv) : NextResponse.json({ error: "Réservation introuvable" }, { status: 404 });
}

export async function DELETE(_request: Request, { params }: Contexte) {
  const compte = await compteClient();
  if (!compte) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  const resultat = await annulerAvantPaiement(compte, (await params).id);
  if (resultat === "ok") return NextResponse.json({ ok: true });
  return resultat === "introuvable"
    ? NextResponse.json({ error: "Réservation introuvable" }, { status: 404 })
    : NextResponse.json({ error: "Cette réservation ne peut plus être annulée ici. Appelez-nous." }, { status: 409 });
}
