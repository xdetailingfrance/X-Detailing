import { NextResponse } from "next/server";
import { ConflitDeVersion } from "@/lib/db";
import { ajusterSupplement, trouverRendezVous } from "@/lib/rendezVous";
import { getSession } from "@/lib/session";
import { aLaPermission } from "@/lib/permissions";
import { journaliser } from "@/lib/audit";
import { emailFacture } from "@/lib/email";

/**
 * Correction du montant depuis le back-office, y compris après la clôture.
 *
 * Une facture déjà envoyée et devenue fausse ne se laisse pas en l'état :
 * elle est reconstruite depuis le dossier, donc la corriger et la renvoyer
 * produit un document juste. Le renvoi est automatique — compter sur
 * quelqu'un pour y penser, c'est le garantir oublié.
 *
 * Réservé aux rôles qui touchent aux finances : un commercial ne corrige pas
 * une facture émise.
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
  const montant = Number(body?.montant);
  const motif = typeof body?.motif === "string" ? body.motif : "";

  try {
    const resultat = await ajusterSupplement(rdv, montant, motif);
    if (!resultat.ok) return NextResponse.json({ error: resultat.error }, { status: 400 });

    await journaliser({
      acteur: session,
      action: "SUPPLEMENT_AJUSTE",
      entite: "RendezVous",
      entiteId: id,
      details: { montant: rdv.supplementMontant, motif: rdv.supplementMotif, ancienTotal: resultat.ancienTotal, nouveauTotal: rdv.prixTotal },
    });

    const envoi = rdv.numeroFacture ? await emailFacture(rdv) : null;
    return NextResponse.json({ prixTotal: rdv.prixTotal, supplementMontant: rdv.supplementMontant, factureRenvoyee: envoi });
  } catch (e) {
    if (e instanceof ConflitDeVersion) {
      return NextResponse.json({ error: "Le dossier a changé entre-temps, rechargez la page." }, { status: 409 });
    }
    throw e;
  }
}
