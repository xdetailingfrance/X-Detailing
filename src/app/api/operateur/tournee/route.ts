import { NextResponse } from "next/server";
import { demandesOuvertes } from "@/lib/alertes";
import { dateParis, debutSemaineParis, decalerJour, jourParis, lirePeriode } from "@/lib/heure";
import { estDisponible } from "@/lib/laveursDisponibles";
import { ligneRdv } from "@/lib/mobile";
import { listerRendezVousAvecRelations } from "@/lib/queries";
import { getSession } from "@/lib/session";

// La semaine de l'opérateur connecté, ou la période demandée par `du` et `jours`. Comme sur le site, il voit ses
// rendez-vous et ce qu'il a à encaisser, jamais un chiffre d'affaires.
export async function GET(request: Request) {
  const session = await getSession();
  if (!session?.operateurId) {
    return NextResponse.json({ error: "Non authentifié comme opérateur" }, { status: 401 });
  }
  const { searchParams } = new URL(request.url);
  const demande = searchParams.get("semaine");
  const base = demande && /^\d{4}-\d{2}-\d{2}$/.test(demande) ? dateParis(demande, "12:00") : new Date();
  const lundi = jourParis(debutSemaineParis(base));
  const { du, jours } = lirePeriode(searchParams, { du: lundi, jours: 7 });
  const rdvs = await listerRendezVousAvecRelations({
    operateurId: session.operateurId,
    statut: { not: "ANNULE" },
    dateHeure: { gte: dateParis(du), lt: dateParis(decalerJour(du, jours)) },
  });
  const [demandes, disponible] = await Promise.all([demandesOuvertes(session.operateurId), estDisponible(session.operateurId)]);
  return NextResponse.json({ lundi, aujourdhui: jourParis(new Date()), rendezVous: rdvs.map(ligneRdv), demandes, disponible });
}
