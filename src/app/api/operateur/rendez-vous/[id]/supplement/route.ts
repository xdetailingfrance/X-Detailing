import { NextResponse } from "next/server";
import { ConflitDeVersion } from "@/lib/db";
import { ajusterSupplement, trouverRendezVous } from "@/lib/rendezVous";
import { getSession } from "@/lib/session";
import { journaliser } from "@/lib/audit";
import { emailFacture } from "@/lib/email";

/**
 * Supplément posé par l'opérateur devant le client.
 *
 * Le cas qui l'a imposée : prestation annoncée 99 €, elle dure plus
 * longtemps, le client accepte 20 € de plus. L'opérateur encaissait 120 € au
 * terminal mais la facture partait à 99 €, et l'écart restait sans pièce
 * justificative.
 *
 * Même garde que le workflow : le RDV doit être affecté à l'appelant. Le
 * middleware n'autorise qu'un préfixe d'URL, jamais un RDV en particulier.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session?.operateurId) {
    return NextResponse.json({ error: "Non authentifié comme opérateur" }, { status: 401 });
  }

  const { id } = await params;
  const rdv = await trouverRendezVous(id);
  if (!rdv) return NextResponse.json({ error: "introuvable" }, { status: 404 });
  if (rdv.operateurId !== session.operateurId) {
    return NextResponse.json({ error: "Ce rendez-vous n'est pas affecté à votre compte." }, { status: 403 });
  }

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

    // Dossier déjà clôturé : la facture émise est devenue fausse, elle est
    // réémise sans attendre qu'on y pense.
    const envoi = rdv.numeroFacture ? await emailFacture(rdv) : null;
    return NextResponse.json({ prixTotal: rdv.prixTotal, supplementMontant: rdv.supplementMontant, factureRenvoyee: envoi });
  } catch (e) {
    if (e instanceof ConflitDeVersion) {
      return NextResponse.json({ error: "Le dossier a changé entre-temps, rechargez la page." }, { status: 409 });
    }
    throw e;
  }
}
