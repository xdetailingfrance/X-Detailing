import { NextResponse } from "next/server";
import { db, historiserDevis } from "@/lib/db";
import { getSession } from "@/lib/session";
import { calculerPrix } from "@/lib/rendezVous";
import { CATEGORIES_VEHICULE } from "@/lib/clients";
import { journaliser } from "@/lib/audit";
import { resoudreCreneauSouhaite, trouverDevis } from "@/lib/devis";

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

  for (const champ of ["typeClient", "nomClient", "telephoneClient", "adresse", "ville", "categorieVehicule", "packId"]) {
    if (!body[champ]) return NextResponse.json({ error: `${champ} requis` }, { status: 400 });
  }
  if (body.typeClient !== "PARTICULIER" && body.typeClient !== "PRO") {
    return NextResponse.json({ error: "typeClient invalide" }, { status: 400 });
  }
  if (!CATEGORIES_VEHICULE.includes(body.categorieVehicule)) {
    return NextResponse.json({ error: "catégorie de véhicule invalide" }, { status: 400 });
  }

  const optionIds: string[] = Array.isArray(body.optionIds)
    ? body.optionIds.filter((o: unknown) => typeof o === "string")
    : [];
  const prix = await calculerPrix(body.packId, body.categorieVehicule, optionIds);
  if (!prix.ok) return NextResponse.json({ error: prix.erreur }, { status: 400 });

  const remisePourcent = Math.min(100, Math.max(0, Number(body.remisePourcent) || 0));
  const fraisDeplacement = Math.max(0, Number(body.fraisDeplacement) || 0);
  const avecAcompte = body.avecAcompte !== false;

  // Le créneau proposé est reconfronté aux disponibilités : entre les deux
  // versions du devis, une réservation a pu prendre l'heure annoncée.
  let dateHeureSouhaitee = devis.dateHeureSouhaitee;
  if (body.jour && body.heure) {
    const creneau = await resoudreCreneauSouhaite(String(body.packId), body.jour, body.heure);
    if (!creneau.ok) {
      return NextResponse.json(
        { error: creneau.error, ...(creneau.creneaux ? { creneaux: creneau.creneaux } : {}) },
        { status: creneau.statut }
      );
    }
    dateHeureSouhaitee = creneau.dateHeure;
  }

  const arrondi = (v: number) => Math.round(v * 100) / 100;
  // Tarif plein, comme à la création : la promotion de vitrine ne descend
  // pas dans une offre négociée (voir le commentaire de POST /api/devis).
  const base = prix.valeur.prixPlein;
  const prixTotal = arrondi(base * (1 - remisePourcent / 100) + fraisDeplacement);
  const acompte = avecAcompte ? arrondi(prixTotal * 0.1) : 0;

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
      typeClient: body.typeClient,
      nomClient: String(body.nomClient),
      telephoneClient: String(body.telephoneClient),
      emailClient: body.emailClient || null,
      raisonSociale: body.typeClient === "PRO" ? body.raisonSociale || null : null,
      adresse: String(body.adresse),
      ville: String(body.ville),
      codePostal: body.codePostal ? String(body.codePostal).trim().slice(0, 10) : null,
      vehiculeDescription: body.vehiculeDescription || "",
      categorieVehicule: body.categorieVehicule,
      packId: body.packId,
      dateHeureSouhaitee,
      optionIds,
      remisePourcent,
      fraisDeplacement,
      avecAcompte,
      prixTotal,
      acompte,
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
    details: { base, remisePourcent, fraisDeplacement, prixTotal, acompte, acceptationCaduque },
  });

  return NextResponse.json({ id, prixTotal, acompte, acceptationCaduque });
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
