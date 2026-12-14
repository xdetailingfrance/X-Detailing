import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSession } from "@/lib/session";
import { aLaPermission } from "@/lib/permissions";
import { journaliser } from "@/lib/audit";

/**
 * Les fenêtres réservées aux professionnels.
 *
 * Un créneau marqué ici n'apparaît plus dans le calendrier public : il
 * reste pour les sociétés sous contrat. C'est ce qui permet de tenir un
 * engagement de volume sans refuser un particulier au dernier moment.
 *
 * Le réglage est volontairement grossier — un jour de la semaine, une
 * heure — parce qu'il décrit une habitude, pas une date.
 */
const JOURS = [0, 1, 2, 3, 4, 5, 6];

export async function GET() {
  const session = await getSession();
  if (!session || !aLaPermission(session.role, "pro")) {
    return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
  }
  const plages = await db.plageReserveePro.findMany({ orderBy: [{ jourSemaine: "asc" }, { heure: "asc" }] });
  return NextResponse.json(plages);
}

export async function POST(request: Request) {
  const session = await getSession();
  if (!session || !aLaPermission(session.role, "pro")) {
    return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
  }
  const corps = await request.json().catch(() => null);
  const jourSemaine = Number(corps?.jourSemaine);
  const heure = String(corps?.heure ?? "");
  if (!JOURS.includes(jourSemaine)) return NextResponse.json({ error: "Jour invalide." }, { status: 400 });
  if (!/^\d{2}:\d{2}$/.test(heure)) return NextResponse.json({ error: "Heure invalide." }, { status: 400 });

  const plage = await db.plageReserveePro.upsert({
    where: { jourSemaine_heure: { jourSemaine, heure } },
    update: {},
    create: { jourSemaine, heure },
  });
  await journaliser({
    acteur: session,
    action: "PLAGE_PRO_AJOUTEE",
    entite: "PlageReserveePro",
    entiteId: plage.id,
    details: `Jour ${jourSemaine} à ${heure}`,
  });
  return NextResponse.json(plage, { status: 201 });
}

export async function DELETE(request: Request) {
  const session = await getSession();
  if (!session || !aLaPermission(session.role, "pro")) {
    return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
  }
  const id = new URL(request.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Plage inconnue." }, { status: 400 });
  await db.plageReserveePro.deleteMany({ where: { id } });
  await journaliser({ acteur: session, action: "PLAGE_PRO_RETIREE", entite: "PlageReserveePro", entiteId: id });
  return NextResponse.json({ ok: true });
}
