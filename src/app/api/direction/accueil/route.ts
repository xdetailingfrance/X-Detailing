import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { gardeDirection } from "@/lib/direction";
import { debutJourParis, finJourParis } from "@/lib/heure";
import { indicateurs } from "@/lib/indicateurs";
import { ligneRdv } from "@/lib/mobile";
import { aLaPermission } from "@/lib/permissions";
import { listerRendezVousAvecRelations } from "@/lib/queries";

export async function GET() {
  const { session, refus } = await gardeDirection("planning");
  if (refus) return refus;
  const maintenant = new Date();
  const [duJour, aConfirmer, chiffres] = await Promise.all([
    listerRendezVousAvecRelations({
      dateHeure: { gte: debutJourParis(maintenant), lt: finJourParis(maintenant) },
      statut: { not: "ANNULE" },
    }),
    db.rendezVous.count({ where: { statut: "EN_ATTENTE", dateHeure: { gte: maintenant } } }),
    aLaPermission(session.role, "finances") ? indicateurs({ periode: "mois" }) : null,
  ]);
  return NextResponse.json({
    aConfirmer,
    duJour: duJour.map(ligneRdv),
    finances: chiffres && {
      periode: chiffres.periode.libelle,
      caRealise: chiffres.caRealise,
      caReserve: chiffres.caReserve,
      nbTermines: chiffres.nbTermines,
      resteARecevoir: chiffres.resteARecevoir,
    },
  });
}
