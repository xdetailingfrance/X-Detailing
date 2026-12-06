import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSession } from "@/lib/session";
import { aLaPermission } from "@/lib/permissions";
import { journaliser } from "@/lib/audit";

/**
 * Retrait d'une facture fournisseur déposée par erreur.
 *
 * La ligne disparaît, le fichier reste dans le stockage : effacer une pièce
 * comptable sur un clic n'est pas une opération qu'on veut rendre facile, et
 * le journal garde la trace du retrait.
 */
export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session || !aLaPermission(session.role, "finances")) {
    return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
  }
  const { id } = await params;
  const ligne = await db.factureFournisseur.findUnique({ where: { id } });
  if (!ligne) return NextResponse.json({ error: "introuvable" }, { status: 404 });

  await db.factureFournisseur.delete({ where: { id } });
  await journaliser({
    acteur: session,
    action: "FACTURE_FOURNISSEUR_RETIREE",
    entite: "FactureFournisseur",
    entiteId: id,
    details: { fournisseur: ligne.fournisseur, montant: ligne.montantTtc.toNumber(), chemin: ligne.chemin },
  });
  return NextResponse.json({ ok: true });
}
