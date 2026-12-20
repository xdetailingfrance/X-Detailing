import { NextResponse } from "next/server";
import { gardeDirection } from "@/lib/direction";
import { enregistrerCommunes } from "@/lib/licencies";

/** Remplace les communes d'un secteur du réseau. */
export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { session, refus } = await gardeDirection("reseau");
  if (refus) return refus;
  const corps = await request.json().catch(() => null);
  if (!Array.isArray(corps?.codes)) return NextResponse.json({ error: "Requête invalide." }, { status: 400 });
  const resultat = await enregistrerCommunes((await params).id, corps.codes.map(String), session);
  return resultat.ok ? NextResponse.json(resultat.valeur) : NextResponse.json({ error: resultat.erreur }, { status: 409 });
}
