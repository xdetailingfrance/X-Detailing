import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSession } from "@/lib/session";
import { aLaPermission } from "@/lib/permissions";
import { journaliser } from "@/lib/audit";
import { bornesPromotion } from "@/lib/promotions";
import { listerPromotions } from "@/lib/queries";

export async function GET() {
  const session = await getSession();
  if (!session || !aLaPermission(session.role, "tarifs")) {
    return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
  }
  return NextResponse.json(await listerPromotions());
}

export async function POST(request: Request) {
  const session = await getSession();
  if (!session || !aLaPermission(session.role, "tarifs")) {
    return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
  }
  const body = await request.json().catch(() => null);
  const nom = typeof body?.nom === "string" ? body.nom.trim().slice(0, 80) : "";
  const type = body?.type === "MONTANT" ? "MONTANT" : body?.type === "POURCENT" ? "POURCENT" : null;
  const valeur = Number(body?.valeur);
  if (!nom) return NextResponse.json({ error: "Donnez un nom à l'opération." }, { status: 400 });
  if (!type) return NextResponse.json({ error: "Type de remise invalide." }, { status: 400 });
  if (!Number.isFinite(valeur) || valeur <= 0) {
    return NextResponse.json({ error: "La remise doit être un nombre positif." }, { status: 400 });
  }
  if (type === "POURCENT" && valeur > 100) {
    return NextResponse.json({ error: "Une remise ne peut pas dépasser 100 %." }, { status: 400 });
  }

  // Nul = toutes les formules. Un identifiant fourni doit exister : une
  // promotion rattachée à une formule inconnue ne s'appliquerait jamais, et
  // personne ne comprendrait pourquoi.
  const packId = typeof body?.packId === "string" && body.packId ? body.packId : null;
  if (packId && !(await db.pack.findUnique({ where: { id: packId } }))) {
    return NextResponse.json({ error: "Formule introuvable." }, { status: 404 });
  }

  const { debut, fin } = bornesPromotion(body?.debut, body?.fin);
  if (debut && fin && fin < debut) {
    return NextResponse.json({ error: "La date de fin précède la date de début." }, { status: 400 });
  }

  const promotion = await db.promotion.create({
    data: {
      packId,
      nom,
      mention: typeof body?.mention === "string" && body.mention.trim() ? body.mention.trim().slice(0, 40) : null,
      type,
      valeur,
      debut,
      fin,
      creePar: session.email ?? null,
    },
  });
  await journaliser({
    acteur: session,
    action: "PROMOTION_CREEE",
    entite: "Promotion",
    entiteId: promotion.id,
    details: { nom, packId, type, valeur, debut, fin },
  });
  return NextResponse.json({ id: promotion.id }, { status: 201 });
}
