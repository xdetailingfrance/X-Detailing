import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { aLaPermission } from "@/lib/permissions";
import { entrepriseComplete } from "@/lib/entreprises";
import { db } from "@/lib/db";
import { emailEspaceProActive } from "@/lib/email";
import { journaliser } from "@/lib/audit";
import type { StatutEntreprise } from "@/lib/pro";

const STATUTS: StatutEntreprise[] = ["EN_ATTENTE", "ACTIVE", "SUSPENDUE"];

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  if (!aLaPermission(session.role, "pro")) return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
  const { id } = await params;
  const entreprise = await entrepriseComplete(id);
  if (!entreprise) return NextResponse.json({ error: "Introuvable" }, { status: 404 });
  return NextResponse.json(entreprise);
}

/**
 * Modifier la fiche société, ou l'activer.
 *
 * L'activation prévient la société : sans message, elle attendrait sans
 * savoir que son espace est ouvert.
 */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  if (!aLaPermission(session.role, "pro")) return NextResponse.json({ error: "Accès refusé" }, { status: 403 });

  const { id } = await params;
  const corps = await request.json().catch(() => null);
  if (!corps) return NextResponse.json({ error: "Requête illisible" }, { status: 400 });

  const avant = await db.entreprise.findUnique({ where: { id } });
  if (!avant) return NextResponse.json({ error: "Introuvable" }, { status: 404 });

  const statut = STATUTS.includes(corps.statut) ? (corps.statut as StatutEntreprise) : avant.statut;
  const apres = await db.entreprise.update({
    where: { id },
    data: {
      statut,
      raisonSociale: corps.raisonSociale?.trim() || avant.raisonSociale,
      logoUrl: corps.logoUrl !== undefined ? corps.logoUrl?.trim() || null : avant.logoUrl,
      emailFacturation:
        corps.emailFacturation !== undefined ? corps.emailFacturation?.trim() || null : avant.emailFacturation,
      telephone: corps.telephone !== undefined ? corps.telephone?.trim() || null : avant.telephone,
      tvaIntra: corps.tvaIntra !== undefined ? corps.tvaIntra?.trim() || null : avant.tvaIntra,
      adresseSiege: corps.adresseSiege !== undefined ? corps.adresseSiege?.trim() || null : avant.adresseSiege,
      codePostalSiege:
        corps.codePostalSiege !== undefined ? corps.codePostalSiege?.trim() || null : avant.codePostalSiege,
      villeSiege: corps.villeSiege !== undefined ? corps.villeSiege?.trim() || null : avant.villeSiege,
    },
  });

  if (avant.statut !== "ACTIVE" && apres.statut === "ACTIVE") {
    const destinataire = apres.emailFacturation;
    if (destinataire) {
      await emailEspaceProActive({
        destinataire,
        raisonSociale: apres.raisonSociale,
        entrepriseId: apres.id,
      });
    }
  }

  await journaliser({
    acteur: session,
    action: "ESPACE_PRO_MODIFIE",
    entite: "Entreprise",
    entiteId: id,
    details: avant.statut !== apres.statut ? `Statut ${avant.statut} → ${apres.statut}` : "Fiche mise à jour",
  });
  return NextResponse.json({ ok: true });
}
