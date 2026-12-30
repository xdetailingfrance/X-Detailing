import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { gardeDirection } from "@/lib/direction";
import { listerEntreprises, totauxB2B } from "@/lib/entreprises";
import { debutMoisParis } from "@/lib/heure";
import { joursAvantFin } from "@/lib/pro";

export async function GET() {
  const { refus } = await gardeDirection("pro");
  if (refus) return refus;
  /*
   * Les sociétés qu'un effacement ne peut pas emporter : celles qui portent
   * une facture, un avoir ou un acompte encaissé. Deux requêtes groupées
   * plutôt qu'un comptage par société — la liste en contiendra beaucoup un
   * jour, et une boucle de requêtes se paye à chaque ouverture de l'écran.
   */
  const [entreprises, totaux, prochains, comptables, avoirs] = await Promise.all([
    listerEntreprises(),
    totauxB2B(debutMoisParis(new Date())),
    db.rendezVous.findMany({
      where: { entrepriseId: { not: null }, statut: { in: ["EN_ATTENTE", "CONFIRME"] }, dateHeure: { gte: new Date() } },
      select: { entrepriseId: true, dateHeure: true },
      orderBy: { dateHeure: "asc" },
    }),
    db.rendezVous.findMany({
      where: {
        entrepriseId: { not: null },
        OR: [{ numeroFacture: { not: null } }, { acompteStatut: "PAYE" }],
      },
      select: { entrepriseId: true },
      distinct: ["entrepriseId"],
    }),
    db.avoir.findMany({
      where: { rendezVous: { entrepriseId: { not: null } } },
      select: { rendezVous: { select: { entrepriseId: true } } },
    }),
  ]);
  const bloquees = new Set<string>([
    ...comptables.map((r) => r.entrepriseId).filter((x): x is string => x != null),
    ...avoirs.map((a) => a.rendezVous.entrepriseId).filter((x): x is string => x != null),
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
        effacable: !bloquees.has(e.id),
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
