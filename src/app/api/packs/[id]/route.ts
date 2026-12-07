import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSession } from "@/lib/session";
import { aLaPermission } from "@/lib/permissions";
import { journaliser } from "@/lib/audit";

/**
 * Modifier une formule : son nom, son texte, sa durée annoncée, sa mise en
 * ligne. La grille de prix a sa propre route (./tarifs).
 *
 * Aucune suppression ici, et ce n'est pas un oubli : une formule est
 * référencée par les rendez-vous et les devis qu'elle a produits. On la
 * retire de la vente (`actif: false`) — elle disparaît du site et de la
 * réservation, et les factures passées continuent de dire ce qui a été
 * vendu.
 */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session || !aLaPermission(session.role, "tarifs")) {
    return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
  }
  const { id } = await params;
  const pack = await db.pack.findUnique({ where: { id } });
  if (!pack) return NextResponse.json({ error: "introuvable" }, { status: 404 });

  const body = await request.json().catch(() => null);
  const data: { nom?: string; description?: string | null; dureeMinMinutes?: number; dureeMaxMinutes?: number; actif?: boolean } = {};
  if (typeof body?.nom === "string" && body.nom.trim()) data.nom = body.nom.trim().slice(0, 80);
  if (typeof body?.description === "string") data.description = body.description.trim().slice(0, 300) || null;
  if (typeof body?.actif === "boolean") data.actif = body.actif;

  // Les deux bornes voyagent ensemble : contrôler la nouvelle minute contre
  // l'ancienne maximale laisserait passer une fourchette inversée.
  if (body?.dureeMinMinutes !== undefined || body?.dureeMaxMinutes !== undefined) {
    const min = Number(body?.dureeMinMinutes ?? pack.dureeMinMinutes);
    const max = Number(body?.dureeMaxMinutes ?? pack.dureeMaxMinutes);
    if (!Number.isInteger(min) || !Number.isInteger(max) || min <= 0 || max < min) {
      return NextResponse.json({ error: "Durées invalides : la borne haute doit suivre la borne basse." }, { status: 400 });
    }
    data.dureeMinMinutes = min;
    data.dureeMaxMinutes = max;
  }
  if (Object.keys(data).length === 0) return NextResponse.json({ error: "rien à modifier" }, { status: 400 });

  await db.pack.update({ where: { id }, data });
  await journaliser({
    acteur: session,
    action: "PACK_MODIFIE",
    entite: "Pack",
    entiteId: id,
    details: { avant: { nom: pack.nom, actif: pack.actif, dureeMinMinutes: pack.dureeMinMinutes, dureeMaxMinutes: pack.dureeMaxMinutes }, apres: data },
  });
  return NextResponse.json({ ok: true });
}
