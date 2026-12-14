import { NextResponse } from "next/server";
import { chercherSiret } from "@/lib/siret";

/**
 * Pré-remplissage public d'une demande d'espace.
 *
 * Ouverte sans session, parce que le formulaire l'est aussi. Elle ne révèle
 * rien de X Detailing : elle relaie une fiche publique du registre des
 * entreprises, que n'importe qui peut déjà consulter.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ siret: string }> }) {
  const { siret } = await params;
  const fiche = await chercherSiret(siret);
  if (!fiche) return NextResponse.json({ error: "Société introuvable" }, { status: 404 });
  // Seulement ce dont le formulaire a besoin.
  return NextResponse.json({
    raisonSociale: fiche.raisonSociale,
    ville: fiche.ville,
    codePostal: fiche.codePostal,
  });
}
