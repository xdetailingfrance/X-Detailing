import { NextResponse } from "next/server";
import { gardeDirection } from "@/lib/direction";
import { heuresDuJour } from "@/lib/disponibilites";
import { listerOptionsActives, listerPacksAvecTarifs } from "@/lib/queries";

// Formules proposées à la prise de rendez-vous, et heures de départ du jour
// choisi. Le prix affiché est indicatif : le serveur recalcule à la création.
export async function GET(request: Request) {
  const { refus } = await gardeDirection("planning");
  if (refus) return refus;
  const jour = new URL(request.url).searchParams.get("jour") ?? "";
  const [packs, options] = await Promise.all([listerPacksAvecTarifs(), listerOptionsActives()]);
  return NextResponse.json({
    heures: /^\d{4}-\d{2}-\d{2}$/.test(jour) ? heuresDuJour(jour) : [],
    formules: packs.map((p) => ({
      id: p.id,
      nom: p.nom,
      dureeMinutes: p.dureeMaxMinutes,
      tarifs: p.tarifs.map((t) => ({ categorie: t.categorie, prix: t.prix })),
    })),
    options: options.map((o) => ({ id: o.id, nom: o.nom, prix: o.prix, unite: o.unite, quantiteMax: o.quantiteMax })),
  });
}
