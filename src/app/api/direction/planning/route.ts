import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { gardeDirection } from "@/lib/direction";
import { dateParis, decalerJour, jourParis, lirePeriode } from "@/lib/heure";
import { ligneRdv } from "@/lib/mobile";
import { listerRendezVousAvecRelations } from "@/lib/queries";

// Le jour, la semaine ou le mois demandé. Trois jours par défaut, pour les
// versions de l'application qui ne précisent rien.
export async function GET(request: Request) {
  const { refus } = await gardeDirection("planning");
  if (refus) return refus;
  const aujourdhui = jourParis(new Date());
  const { du, jours: nb } = lirePeriode(new URL(request.url).searchParams, { du: aujourdhui, jours: 3 });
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
