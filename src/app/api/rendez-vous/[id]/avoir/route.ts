import { NextResponse } from "next/server";
import { trouverRendezVous } from "@/lib/rendezVous";
import { etablirAvoir } from "@/lib/avoir";
import { getSession } from "@/lib/session";
import { aLaPermission } from "@/lib/permissions";
import { journaliser } from "@/lib/audit";

/**
 * Émission d'un avoir sur une facture déjà partie.
 *
 * Réservé aux rôles qui touchent aux finances : contrepasser une facture
 * est un acte comptable, pas une correction d'affichage.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session || !aLaPermission(session.role, "finances")) {
    return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
  }

  const { id } = await params;
  const rdv = await trouverRendezVous(id);
  if (!rdv) return NextResponse.json({ error: "introuvable" }, { status: 404 });

  const body = await request.json().catch(() => null);
  const resultat = await etablirAvoir(
    rdv,
    Number(body?.montant),
    typeof body?.motif === "string" ? body.motif : "",
    session.email
  );
  if (!resultat.ok) return NextResponse.json({ error: resultat.error }, { status: 400 });

  await journaliser({
    acteur: session,
    action: "AVOIR_EMIS",
    entite: "RendezVous",
    entiteId: id,
    details: { numero: resultat.numero, montant: resultat.montant, numeroFacture: rdv.numeroFacture },
  });
  return NextResponse.json(resultat);
}
