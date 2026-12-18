import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { gardeDirection } from "@/lib/direction";
import { dossierRdv } from "@/lib/mobile";
import { rendezVousAvecRelations } from "@/lib/queries";

// Les photos restent servies à la seule direction (route /api/photos) :
// l'application n'affiche que leur nombre aux autres rôles.
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { session, refus } = await gardeDirection("planning");
  if (refus) return refus;
  const { id } = await params;
  const rdv = await rendezVousAvecRelations(id);
  if (!rdv) return NextResponse.json({ error: "introuvable" }, { status: 404 });
  return NextResponse.json({
    ...dossierRdv(rdv),
    nbPassages: await db.rendezVous.count({ where: { clientId: rdv.clientId, statut: "TERMINE" } }),
    photosVisibles: session.role === "OWNER" || session.role === "RESPONSABLE",
    historique: rdv.historique,
  });
}
