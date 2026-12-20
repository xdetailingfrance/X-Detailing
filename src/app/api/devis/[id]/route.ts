import { NextResponse } from "next/server";
import { db, historiserDevis } from "@/lib/db";
import { getSession } from "@/lib/session";
import { journaliser } from "@/lib/audit";
import { detailsJournal, preparerDevis, trouverDevis } from "@/lib/devis";

/**
 * Jusqu'où un devis se laisse encore reprendre.
 *
 * Tant que rien n'a été encaissé, un devis n'est qu'une proposition : la
 * corriger ou l'abandonner ne retire rien à personne. Dès que l'acompte
 * est payé ou que le rendez-vous existe, ce n'est plus une proposition
 * mais un engagement, avec de l'argent derrière — on n'y touche plus.
 */
function verrou(statut: string): string | null {
  if (statut === "ACOMPTE_PAYE") {
    return "L'acompte de ce devis est payé : il ne peut plus être ni modifié ni supprimé. Remboursez l'acompte si l'offre doit changer.";
  }
  if (statut === "RDV_CREE") {
    return "Ce devis est devenu un rendez-vous. C'est le rendez-vous qu'il faut reprendre, pas le devis qui l'a produit.";
  }
  return null;
}

/**
 * Reprendre un devis.
 *
 * Le prix est recalculé ici de bout en bout, comme à la création : rien
 * de ce que le navigateur annonce n'engage. Le numéro et le lien public
 * ne changent pas — c'est le même devis, dans une version corrigée, et
 * le client qui avait reçu le lien y verra la nouvelle.
 */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session || session.role === "OPERATEUR" || session.role === "COMPTABLE") {
    return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
  }

  const { id } = await params;
  const devis = await trouverDevis(id);
  if (!devis) return NextResponse.json({ error: "Devis introuvable" }, { status: 404 });

  const refus = verrou(devis.statut);
  if (refus) return NextResponse.json({ error: refus }, { status: 409 });

  const body = await request.json().catch(() => null);
  if (!body) return NextResponse.json({ error: "corps invalide" }, { status: 400 });

  const prepare = await preparerDevis(body);
  if (!prepare.ok) {
    return NextResponse.json(
      { error: prepare.error, ...(prepare.creneaux ? { creneaux: prepare.creneaux } : {}) },
      { status: prepare.statut }
    );
  }
  const { donnees } = prepare;
  // Sans nouveau créneau choisi, celui déjà proposé au client demeure.
  if (!donnees.dateHeureSouhaitee && donnees.packId) donnees.dateHeureSouhaitee = devis.dateHeureSouhaitee;
  const prixTotal = Number(donnees.prixTotal);

  /*
   * Un devis accepté qui change n'est plus celui qui a été accepté : il
   * repart en « envoyé », et le client devra se prononcer sur la nouvelle
   * version. Tenir quelqu'un à une offre modifiée après coup n'aurait
   * aucune valeur, ni commerciale ni juridique.
   */
  const acceptationCaduque = devis.statut === "ACCEPTE";

  await db.devis.update({
    where: { id },
    data: {
      ...donnees,
      ...(acceptationCaduque ? { statut: "ENVOYE" as const, accepteAt: null } : {}),
    },
  });

  const ancien = Number(devis.prixTotal);
  await historiserDevis(
    devis,
    ancien === prixTotal
      ? "Devis modifié."
      : `Devis modifié : total ${ancien.toFixed(2)} € → ${prixTotal.toFixed(2)} €.`
  );
  if (acceptationCaduque) {
    await historiserDevis(devis, "L'acceptation est caduque : le client doit se prononcer sur la nouvelle version.");
  }

  await journaliser({
    acteur: session,
    action: "DEVIS_MODIFIE",
    entite: "Devis",
    entiteId: id,
    details: { ...detailsJournal(donnees), acceptationCaduque },
  });

  return NextResponse.json({ id, prixTotal, acompte: Number(donnees.acompte), acceptationCaduque });
}

/**
 * Supprimer un devis.
 *
 * Son numéro, lui, reste consommé : la séquence des devis ne se rebouche
 * pas, pas plus que celle des factures. C'est le prix d'une suppression,
 * et l'écran le dit avant.
 */
export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session || session.role === "OPERATEUR" || session.role === "COMPTABLE") {
    return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
  }

  const { id } = await params;
  const devis = await db.devis.findUnique({
    where: { id },
    select: { id: true, numeroDevis: true, nomClient: true, statut: true },
  });
  if (!devis) return NextResponse.json({ error: "Devis introuvable" }, { status: 404 });

  const refus = verrou(devis.statut);
  if (refus) return NextResponse.json({ error: refus }, { status: 409 });

  await db.devis.delete({ where: { id } });
  await journaliser({
    acteur: session,
    action: "DEVIS_SUPPRIME",
    entite: "Devis",
    entiteId: id,
    details: `${devis.numeroDevis ?? "brouillon"} — ${devis.nomClient}`,
  });
  return NextResponse.json({ supprime: true, numeroDevis: devis.numeroDevis });
}
