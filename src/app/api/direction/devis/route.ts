import { NextResponse } from "next/server";
import { db, sansDecimal } from "@/lib/db";
import { gardeDirection } from "@/lib/direction";

export async function GET() {
  const { refus } = await gardeDirection("devis");
  if (refus) return refus;
  const devis = sansDecimal(
    await db.devis.findMany({
      orderBy: { createdAt: "desc" },
      take: 100,
      select: {
        id: true, token: true, numeroDevis: true, nomClient: true, raisonSociale: true, prixTotal: true,
        statut: true, createdAt: true, vehiculeDescription: true, telephoneClient: true, ville: true,
        pack: { select: { nom: true } },
      },
    })
  );
  return NextResponse.json({ devis });
}
