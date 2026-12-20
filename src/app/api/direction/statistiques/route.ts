import { NextResponse } from "next/server";
import { gardeDirection } from "@/lib/direction";
import { indicateurs, serieCA, type Periode } from "@/lib/indicateurs";

const PERIODES: Periode[] = ["jour", "semaine", "mois", "annee"];

export async function GET(request: Request) {
  const { refus } = await gardeDirection("finances");
  if (refus) return refus;
  const demande = new URL(request.url).searchParams.get("periode") as Periode;
  const periode = PERIODES.includes(demande) ? demande : "mois";
  const granularite = periode === "annee" ? "annee" : periode === "mois" ? "mois" : "semaine";
  const [k, serie] = await Promise.all([indicateurs({ periode }), serieCA(granularite, { periode })]);
  return NextResponse.json({
    libelle: k.periode.libelle,
    caReserve: k.caReserve,
    caRealise: k.caRealise,
    acomptesStripe: k.encaisseVerifie,
    carteDeclaree: k.declareCarte,
    especesDeclarees: k.declareEspeces,
    resteARecevoir: k.resteARecevoir,
    nbReservations: k.nbReservations,
    nbTermines: k.nbTermines,
    panierMoyen: k.nbReservations ? Math.round(((k.caReserve + k.caRealise) / k.nbReservations) * 100) / 100 : null,
    reseau: k.reseau,
    serie: serie.slice(-6),
  });
}
