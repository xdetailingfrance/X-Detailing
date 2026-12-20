import { NextResponse } from "next/server";
import { db, sansDecimal } from "@/lib/db";
import { gardeDirection } from "@/lib/direction";
import { libelleDuree } from "@/lib/devisSociete";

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
        pack: { select: { nom: true } }, dureeMois: true,
      },
    })
  );
  // `pack` reste toujours présent : les versions déjà installées le lisent.
  return NextResponse.json({
    devis: devis.map((d) => ({ ...d, pack: d.pack ?? { nom: d.dureeMois ? `Passages sur ${libelleDuree(d.dureeMois)}` : "Passages" } })),
  });
}
