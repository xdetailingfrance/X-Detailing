import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSession } from "@/lib/session";
import { aLaPermission } from "@/lib/permissions";
import { journaliser } from "@/lib/audit";
import { bornesPromotion } from "@/lib/promotions";

/**
 * Activer, suspendre ou corriger une opération. Les rendez-vous déjà pris
 * ne bougent pas : leur promotion est figée à la réservation
 * (RendezVous.promotionNom / promotionMontant).
 */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session || !aLaPermission(session.role, "tarifs")) {
    return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
  }
  const { id } = await params;
  const promotion = await db.promotion.findUnique({ where: { id } });
  if (!promotion) return NextResponse.json({ error: "introuvable" }, { status: 404 });

  const body = await request.json().catch(() => null);
  const data: { actif?: boolean; nom?: string; mention?: string | null; valeur?: number; debut?: Date | null; fin?: Date | null } = {};
  if (typeof body?.actif === "boolean") data.actif = body.actif;
  if (typeof body?.nom === "string" && body.nom.trim()) data.nom = body.nom.trim().slice(0, 80);
  if (typeof body?.mention === "string") data.mention = body.mention.trim().slice(0, 40) || null;
  if (body?.valeur !== undefined) {
    const valeur = Number(body.valeur);
    if (!Number.isFinite(valeur) || valeur <= 0 || (promotion.type === "POURCENT" && valeur > 100)) {
      return NextResponse.json({ error: "Remise invalide." }, { status: 400 });
    }
    data.valeur = valeur;
  }
  if (body?.debut !== undefined || body?.fin !== undefined) {
    const bornes = bornesPromotion(body?.debut ?? null, body?.fin ?? null);
    if (bornes.debut && bornes.fin && bornes.fin < bornes.debut) {
      return NextResponse.json({ error: "La date de fin précède la date de début." }, { status: 400 });
    }
    data.debut = bornes.debut;
    data.fin = bornes.fin;
  }
  if (Object.keys(data).length === 0) return NextResponse.json({ error: "rien à modifier" }, { status: 400 });

  await db.promotion.update({ where: { id }, data });
  await journaliser({
    acteur: session,
    action: "PROMOTION_MODIFIEE",
    entite: "Promotion",
    entiteId: id,
    details: { nom: promotion.nom, ...data },
  });
  return NextResponse.json({ ok: true });
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session || !aLaPermission(session.role, "tarifs")) {
    return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
  }
  const { id } = await params;
  const promotion = await db.promotion.findUnique({ where: { id } });
  if (!promotion) return NextResponse.json({ error: "introuvable" }, { status: 404 });
  await db.promotion.delete({ where: { id } });
  await journaliser({
    acteur: session,
    action: "PROMOTION_SUPPRIMEE",
    entite: "Promotion",
    entiteId: id,
    details: { nom: promotion.nom, valeur: promotion.valeur.toNumber() },
  });
  return NextResponse.json({ ok: true });
}
