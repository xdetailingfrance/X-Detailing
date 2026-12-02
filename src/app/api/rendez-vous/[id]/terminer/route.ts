import { NextResponse } from "next/server";
import { ConflitDeVersion } from "@/lib/db";
import { trouverRendezVous } from "@/lib/rendezVous";
import { appliquerActionWorkflow } from "@/lib/workflow";
import { getSession } from "@/lib/session";
import { aLaPermission } from "@/lib/permissions";
import { journaliser } from "@/lib/audit";

/**
 * « Terminer » depuis le back-office.
 *
 * Route dédiée plutôt qu'un statut de plus dans STATUTS_MANUELS : passer
 * un dossier en TERMINE n'est pas un changement d'étiquette, cela le fait
 * entrer dans le chiffre d'affaires réalisé. Le geste mérite sa trace
 * d'audit propre.
 *
 * Terminer n'encaisse pas : le paiement se confirme à part, et c'est lui
 * qui déclenche la facture.
 */
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session || !aLaPermission(session.role, "planning")) {
    return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
  }

  const { id } = await params;
  const rdv = await trouverRendezVous(id);
  if (!rdv) return NextResponse.json({ error: "introuvable" }, { status: 404 });

  try {
    const resultat = await appliquerActionWorkflow(rdv, { type: "TERMINER_PRESTATION" });
    if (!resultat.ok) return NextResponse.json({ error: resultat.error }, { status: 400 });

    await journaliser({
      acteur: session,
      action: "RDV_TERMINE_BACK_OFFICE",
      entite: "RendezVous",
      entiteId: id,
      details: {
        prixTotal: rdv.prixTotal,
        avecReleve: !!rdv.signatureFinDataUrl && rdv.photosApres.every((p) => p.prise),
      },
    });
    return NextResponse.json({ statut: rdv.statut });
  } catch (e) {
    if (e instanceof ConflitDeVersion) {
      return NextResponse.json({ error: "Le dossier a changé entre-temps, rechargez la page." }, { status: 409 });
    }
    throw e;
  }
}
