import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { gardeDirection } from "@/lib/direction";
import { dateParis, decalerJour, jourParis } from "@/lib/heure";
import { ligneRdv } from "@/lib/mobile";
import { listerRendezVousAvecRelations } from "@/lib/queries";

// Trois jours par défaut : ce qui tient lisiblement sur un téléphone.
export async function GET(request: Request) {
  const { refus } = await gardeDirection("planning");
  if (refus) return refus;
  const { searchParams } = new URL(request.url);
  const aujourdhui = jourParis(new Date());
  const demande = searchParams.get("du") ?? "";
  const du = /^\d{4}-\d{2}-\d{2}$/.test(demande) ? demande : aujourdhui;
  const nb = Math.min(7, Math.max(1, Number(searchParams.get("jours")) || 3));
  const [rdvs, operateurs] = await Promise.all([
    listerRendezVousAvecRelations({
      dateHeure: { gte: dateParis(du), lt: dateParis(decalerJour(du, nb)) },
      statut: { not: "ANNULE" },
    }),
    db.operateur.findMany({
      where: { statut: "ACTIF" },
      select: { id: true, prenom: true },
      orderBy: { createdAt: "asc" },
    }),
  ]);
  return NextResponse.json({
    aujourdhui,
    jours: Array.from({ length: nb }, (_, i) => decalerJour(du, i)),
    operateurs,
    rendezVous: rdvs.map(ligneRdv),
  });
}
