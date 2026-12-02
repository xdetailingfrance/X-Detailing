import { NextResponse } from "next/server";
import { ConflitDeVersion } from "@/lib/db";
import { ajouterAjustement, retirerAjustement, trouverRendezVous } from "@/lib/rendezVous";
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

  try {
    // Deux opérations sur la même route : poser une correction, ou retirer
    // celle qu'on vient de poser par erreur.
    const resultat =
      typeof body?.retirer === "number"
        ? await retirerAjustement(rdv, body.retirer)
        : await ajouterAjustement(
            rdv,
            Number(body?.montant),
            typeof body?.motif === "string" ? body.motif : ""
          );
    if (!resultat.ok) return NextResponse.json({ error: resultat.error }, { status: 400 });

    await journaliser({
      acteur: session,
      action: "MONTANT_CORRIGE",
      entite: "RendezVous",
      entiteId: id,
      details: { ajustements: rdv.ajustements.length, ancienTotal: resultat.ancienTotal, nouveauTotal: rdv.prixTotal },
    });

    // Dossier déjà clôturé : la facture émise est devenue fausse, elle est
    // réémise sans attendre qu'on y pense.
    const envoi = rdv.numeroFacture ? await emailFacture(rdv) : null;
    return NextResponse.json({ prixTotal: rdv.prixTotal, ajustements: rdv.ajustements, factureRenvoyee: envoi });
  } catch (e) {
    if (e instanceof ConflitDeVersion) {
      return NextResponse.json({ error: "Le dossier a changé entre-temps, rechargez la page." }, { status: 409 });
    }
    throw e;
  }
}
