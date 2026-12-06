import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSession } from "@/lib/session";
import { aLaPermission } from "@/lib/permissions";
import { journaliser } from "@/lib/audit";
import { deposerPieceComptable } from "@/lib/photos";
import { CATEGORIES_FOURNISSEUR, type CategorieFournisseur } from "@/lib/comptabilite";

/**
 * Dépôt d'une facture fournisseur.
 *
 * Le fichier part d'abord au stockage privé ; la ligne n'est créée qu'une
 * fois le dépôt confirmé. L'inverse laisserait des écritures sans pièce,
 * c'est-à-dire des montants que rien ne justifie.
 */
export async function POST(request: Request) {
  const session = await getSession();
  if (!session || !aLaPermission(session.role, "finances")) {
    return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
  }

  const formulaire = await request.formData().catch(() => null);
  if (!formulaire) return NextResponse.json({ error: "envoi invalide" }, { status: 400 });

  const fournisseur = String(formulaire.get("fournisseur") ?? "").trim();
  const reference = String(formulaire.get("reference") ?? "").trim();
  const dateBrute = String(formulaire.get("date") ?? "");
  const montant = Number(String(formulaire.get("montantTtc") ?? "").replace(",", "."));
  const categorie = String(formulaire.get("categorie") ?? "AUTRE");
  const fichier = formulaire.get("fichier");

  if (fournisseur.length < 2) return NextResponse.json({ error: "Nom du fournisseur requis." }, { status: 400 });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateBrute)) {
    return NextResponse.json({ error: "Date invalide." }, { status: 400 });
  }
  if (!Number.isFinite(montant) || montant <= 0) {
    return NextResponse.json({ error: "Montant invalide." }, { status: 400 });
  }
  if (!CATEGORIES_FOURNISSEUR.includes(categorie as CategorieFournisseur)) {
    return NextResponse.json({ error: "Catégorie inconnue." }, { status: 400 });
  }
  if (!(fichier instanceof File)) {
    return NextResponse.json({ error: "Fichier manquant." }, { status: 400 });
  }

  const id = crypto.randomUUID();
  const depot = await deposerPieceComptable(id, fichier);
  if (!depot.ok) return NextResponse.json({ error: depot.error }, { status: 400 });

  const ligne = await db.factureFournisseur.create({
    data: {
      id,
      fournisseur,
      reference: reference || null,
      date: new Date(`${dateBrute}T12:00:00Z`),
      montantTtc: montant,
      categorie,
      chemin: depot.chemin,
      nomFichier: fichier.name,
      typeMime: fichier.type,
      deposePar: session.email,
    },
  });
  await journaliser({
    acteur: session,
    action: "FACTURE_FOURNISSEUR_DEPOSEE",
    entite: "FactureFournisseur",
    entiteId: ligne.id,
    details: { fournisseur, montant, categorie },
  });
  return NextResponse.json({ id: ligne.id });
}
