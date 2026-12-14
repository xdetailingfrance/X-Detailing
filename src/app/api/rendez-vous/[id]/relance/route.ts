import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { aLaPermission } from "@/lib/permissions";
import { db, versRdv } from "@/lib/db";
import { emailRelanceFacturePro } from "@/lib/email";
import { joursDeRetard } from "@/lib/pro";
import { journaliser } from "@/lib/audit";

/**
 * Relancer une facture professionnelle.
 *
 * Envoyée à l'adresse de facturation de la société, pas à un compte
 * particulier : c'est elle qui règle.
 */
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  if (!aLaPermission(session.role, "finances")) return NextResponse.json({ error: "Accès refusé" }, { status: 403 });

  const { id } = await params;
  const ligne = await db.rendezVous.findUnique({ where: { id }, include: { entreprise: true } });
  if (!ligne?.numeroFacture || !ligne.entreprise) {
    return NextResponse.json({ error: "Facture professionnelle introuvable." }, { status: 404 });
  }
  const destinataire = ligne.entreprise.emailFacturation;
  if (!destinataire) {
    return NextResponse.json(
      { error: "Aucune adresse de facturation n'est renseignée pour cette société." },
      { status: 400 }
    );
  }

  const rdv = versRdv(ligne);
  const jours = rdv.dateEcheance ? joursDeRetard(rdv.dateEcheance) : 0;
  const envoi = await emailRelanceFacturePro(rdv, jours, destinataire);

  await journaliser({
    acteur: session,
    action: "RELANCE_FACTURE_PRO",
    entite: "RendezVous",
    entiteId: id,
    details: envoi.envoye ? `Relance envoyée à ${destinataire}` : `Échec : ${envoi.erreur ?? "inconnu"}`,
  });
  if (!envoi.envoye) return NextResponse.json({ error: envoi.erreur ?? "Envoi impossible." }, { status: 502 });
  return NextResponse.json({ ok: true, jours });
}
