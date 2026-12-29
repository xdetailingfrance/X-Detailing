import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { journaliser } from "@/lib/audit";
import { jourParis } from "@/lib/heure";
import { indisponibilitesOperateur, poserIndisponibilite } from "@/lib/indisponibilites";

/*
 * Ses propres congés, et rien d'autre.
 *
 * Cette route vit sous /api/operateur/ (au singulier) parce que c'est le
 * seul préfixe d'API qu'un compte purement opérateur franchit : le proxy
 * ferme tout le reste. Aucun identifiant ne circule dans l'URL — il vient
 * de la session —, donc personne ne pose un congé sur le dos d'un collègue.
 */
export async function GET(request: Request) {
  const session = await getSession();
  if (!session?.operateurId) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  const depuis = new URL(request.url).searchParams.get("depuis") ?? jourParis(new Date());
  return NextResponse.json({
    indisponibilites: await indisponibilitesOperateur(session.operateurId, depuis),
  });
}

export async function POST(request: Request) {
  const session = await getSession();
  if (!session?.operateurId) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  const body = await request.json().catch(() => null);
  if (!body) return NextResponse.json({ error: "Requête invalide" }, { status: 400 });

  const resultat = await poserIndisponibilite({
    operateurId: session.operateurId,
    jour: String(body.jour ?? ""),
    heure: body.heure == null || body.heure === "" ? null : String(body.heure),
    motif: body.motif == null ? null : String(body.motif),
  });
  if (!resultat.ok) return NextResponse.json({ error: resultat.erreur }, { status: 400 });

  await journaliser({
    acteur: session,
    action: "INDISPONIBILITE_POSEE",
    entite: "Operateur",
    entiteId: session.operateurId,
    details: `${body.jour}${body.heure ? ` à ${body.heure}` : " (journée)"}${body.motif ? ` — ${body.motif}` : ""}`,
  });
  return NextResponse.json(resultat.valeur, { status: 201 });
}
