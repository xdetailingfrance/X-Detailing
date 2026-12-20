import { NextResponse } from "next/server";
import { journaliser } from "@/lib/audit";
import { db } from "@/lib/db";
import { gardeDirection } from "@/lib/direction";
import { lireSecteur } from "@/lib/secteurReseau";

/** Nouveau secteur du réseau, ouvert tant qu'il n'a pas de licencié. */
export async function POST(request: Request) {
  const { session, refus } = await gardeDirection("reseau");
  if (refus) return refus;
  const lu = lireSecteur(await request.json().catch(() => null));
  if (!lu.ok) return NextResponse.json({ error: lu.erreur }, { status: 400 });
  if (!lu.valeur.nom) return NextResponse.json({ error: "Donnez un nom au secteur." }, { status: 400 });
  const secteur = await db.secteur.create({ data: { ...lu.valeur, nom: lu.valeur.nom, reseau: true } });
  await journaliser({ acteur: session, action: "SECTEUR_CREE", entite: "Secteur", entiteId: secteur.id, details: { reseau: true } });
  return NextResponse.json({ id: secteur.id }, { status: 201 });
}
