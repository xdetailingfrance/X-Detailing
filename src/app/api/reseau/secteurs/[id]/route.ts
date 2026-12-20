import { NextResponse } from "next/server";
import { journaliser } from "@/lib/audit";
import { db } from "@/lib/db";
import { gardeDirection } from "@/lib/direction";
import { lireSecteur } from "@/lib/secteurReseau";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Params) {
  const { session, refus } = await gardeDirection("reseau");
  if (refus) return refus;
  const { id } = await params;
  const corps = await request.json().catch(() => null);
  const lu = lireSecteur(corps);
  if (!lu.ok) return NextResponse.json({ error: lu.erreur }, { status: 400 });
  // Reprendre le secteur le rouvre. Les lavages déjà confiés restent au licencié.
  const { count } = await db.secteur.updateMany({ where: { id, reseau: true }, data: { ...lu.valeur, ...(corps?.reprendre === true ? { licencieId: null } : {}) } });
  if (count === 0) return NextResponse.json({ error: "Secteur introuvable." }, { status: 404 });
  await journaliser({ acteur: session, action: corps?.reprendre === true ? "SECTEUR_REPRIS" : "SECTEUR_MODIFIE", entite: "Secteur", entiteId: id, details: lu.valeur });
  return NextResponse.json({ ok: true });
}

export async function DELETE(_request: Request, { params }: Params) {
  const { session, refus } = await gardeDirection("reseau");
  if (refus) return refus;
  const { id } = await params;
  const { count } = await db.secteur.deleteMany({ where: { id, reseau: true, licencieId: null, rendezVous: { none: {} } } });
  if (count === 0) return NextResponse.json({ error: "Ce secteur a un licencié ou des lavages : il ne peut pas être supprimé." }, { status: 409 });
  await journaliser({ acteur: session, action: "SECTEUR_SUPPRIME", entite: "Secteur", entiteId: id });
  return NextResponse.json({ ok: true });
}
