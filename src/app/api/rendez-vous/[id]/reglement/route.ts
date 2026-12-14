import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { aLaPermission } from "@/lib/permissions";
import { enregistrerPaiement } from "@/lib/entreprises";
import { notifierEntreprise } from "@/lib/notificationsPro";
import { db } from "@/lib/db";
import { journaliser } from "@/lib/audit";
import { euros } from "@/lib/pro";

const MOYENS = ["VIREMENT", "CHEQUE", "CARTE", "ESPECES", "PRELEVEMENT"];

/**
 * Un règlement reçu sur une facture professionnelle.
 *
 * Saisi à la main : la V1 n'est reliée à aucune banque, et une
 * réconciliation automatique mal réglée vaut moins qu'une saisie honnête.
 * Le statut, lui, n'est jamais saisi — il se déduit.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  if (!aLaPermission(session.role, "finances")) return NextResponse.json({ error: "Accès refusé" }, { status: 403 });

  const { id } = await params;
  const corps = await request.json().catch(() => null);
  const moyen = String(corps?.moyen ?? "VIREMENT").toUpperCase();
  if (!MOYENS.includes(moyen)) return NextResponse.json({ error: "Moyen de paiement inconnu" }, { status: 400 });

  const resultat = await enregistrerPaiement(
    id,
    Number(corps?.montant ?? 0),
    String(corps?.date ?? ""),
    moyen,
    corps?.reference ? String(corps.reference) : null,
    session.email
  );
  if (!resultat.ok) return NextResponse.json({ error: resultat.erreur }, { status: 400 });

  const rdv = await db.rendezVous.findUnique({
    where: { id },
    select: { entrepriseId: true, numeroFacture: true },
  });
  if (rdv?.entrepriseId) {
    await notifierEntreprise(rdv.entrepriseId, "factures", {
      type: "PAIEMENT_RECU",
      titre: `Règlement reçu — facture ${rdv.numeroFacture}`,
      corps:
        resultat.valeur.reste > 0
          ? `Reste ${euros(resultat.valeur.reste)} à régler.`
          : "Cette facture est soldée. Merci.",
      lien: "/espace-pro/factures",
    });
  }

  await journaliser({
    acteur: session,
    action: "PAIEMENT_FACTURE_PRO",
    entite: "RendezVous",
    entiteId: id,
    details: `${corps?.montant} € par ${moyen} — reste ${resultat.valeur.reste} €`,
  });
  return NextResponse.json(resultat.valeur);
}
