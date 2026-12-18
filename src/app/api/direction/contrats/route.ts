import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { gardeDirection } from "@/lib/direction";
import { listerEntreprises, totauxB2B } from "@/lib/entreprises";
import { debutMoisParis } from "@/lib/heure";
import { joursAvantFin } from "@/lib/pro";

export async function GET() {
  const { refus } = await gardeDirection("pro");
  if (refus) return refus;
  const [entreprises, totaux, prochains] = await Promise.all([
    listerEntreprises(),
    totauxB2B(debutMoisParis(new Date())),
    db.rendezVous.findMany({
      where: { entrepriseId: { not: null }, statut: { in: ["EN_ATTENTE", "CONFIRME"] }, dateHeure: { gte: new Date() } },
      select: { entrepriseId: true, dateHeure: true },
      orderBy: { dateHeure: "asc" },
    }),
  ]);
  return NextResponse.json({
    totaux,
    entreprises: entreprises.map((e) => {
      const contrat = e.contrats[0];
      return {
        id: e.id,
        nom: e.raisonSociale,
        demo: e.demo,
        statut: e.statut,
        nbRdv: e._count.rendezVous,
        prochain: prochains.find((p) => p.entrepriseId === e.id)?.dateHeure ?? null,
        contrat: contrat
          ? {
              statut: contrat.statut,
              dureeMois: contrat.dureeMois,
              exclusivite: contrat.exclusivite,
              volumeMensuel: contrat.volumeMensuel,
              joursAvantFin: joursAvantFin(contrat.dateFin),
            }
          : null,
      };
    }),
  });
}
