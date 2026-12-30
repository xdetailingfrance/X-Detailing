import { NextResponse } from "next/server";
import { gardeDirection } from "@/lib/direction";
import { heuresDuJour } from "@/lib/disponibilites";
import { listerFormulesAVendre, listerOptionsActives } from "@/lib/queries";

// Formules proposées à la prise de rendez-vous, et heures de départ du jour
// choisi. `prixPromo` est le prix réellement facturé quand une promotion court ;
// le serveur recalcule à la création et refuse si le montant a bougé.
export async function GET(request: Request) {
  const { refus } = await gardeDirection("planning");
  if (refus) return refus;
  const jour = new URL(request.url).searchParams.get("jour") ?? "";
  const [packs, options] = await Promise.all([listerFormulesAVendre(), listerOptionsActives()]);
  return NextResponse.json({
    heures: /^\d{4}-\d{2}-\d{2}$/.test(jour) ? await heuresDuJour(jour) : [],
    formules: packs.map((p) => ({
      id: p.id,
      nom: p.nom,
      dureeMinutes: p.dureeMaxMinutes,
      tarifs: p.tarifs,
    })),
    options: options.map((o) => ({ id: o.id, nom: o.nom, prix: o.prix, unite: o.unite, quantiteMax: o.quantiteMax })),
  });
}
