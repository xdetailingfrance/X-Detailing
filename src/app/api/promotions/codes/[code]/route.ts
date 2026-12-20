import { NextResponse } from "next/server";
import { journaliser } from "@/lib/audit";
import { db } from "@/lib/db";
import { aLaPermission } from "@/lib/permissions";
import { getSession } from "@/lib/session";

// Arrêter ou reprendre un code promo. Les réservations prises le gardent.
export async function PATCH(request: Request, { params }: { params: Promise<{ code: string }> }) {
  const session = await getSession();
  if (!session || !aLaPermission(session.role, "tarifs")) return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
  const { code } = await params;
  const body = await request.json().catch(() => null);
  if (typeof body?.actif !== "boolean") return NextResponse.json({ error: "Rien à modifier." }, { status: 400 });
  const { count } = await db.codePromo.updateMany({ where: { code }, data: { actif: body.actif } });
  if (count === 0) return NextResponse.json({ error: "Code introuvable." }, { status: 404 });
  await journaliser({ acteur: session, action: "CODE_PROMO_MODIFIE", entite: "CodePromo", entiteId: code, details: { actif: body.actif } });
  return NextResponse.json({ ok: true });
}
