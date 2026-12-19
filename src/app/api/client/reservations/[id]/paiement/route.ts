import { NextResponse } from "next/server";
import { compteClient, reprendrePaiement } from "@/lib/espaceClient";

// Reprendre le paiement de l'acompte, tant que la page de Stripe est ouverte.
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const compte = await compteClient();
  if (!compte) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  const acompte = await reprendrePaiement(compte, (await params).id);
  if (!acompte) return NextResponse.json({ error: "Réservation introuvable" }, { status: 404 });
  if (acompte.etat === "CLOS") {
    return NextResponse.json({ error: "Le délai de paiement est dépassé. Réservez un nouveau créneau." }, { status: 409 });
  }
  return NextResponse.json({ paye: acompte.etat === "PAYE", url: acompte.url });
}
