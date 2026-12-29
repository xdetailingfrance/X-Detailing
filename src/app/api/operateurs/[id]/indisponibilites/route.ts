import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { aLaPermission } from "@/lib/permissions";
import { journaliser } from "@/lib/audit";
import { jourParis } from "@/lib/heure";
import { indisponibilitesOperateur, poserIndisponibilite } from "@/lib/indisponibilites";

/*
 * Congés et repos d'un opérateur.
 *
 * Deux portes, une seule règle : la direction gère tout le monde, un laveur
 * ne gère que lui. Un compte purement opérateur n'atteint même pas cette
 * route (le proxy ferme /api/ aux rôles OPERATEUR) ; la vérification reste
 * ici parce que les rôles mixtes, eux, y arrivent.
 */
async function autorise(id: string) {
  const session = await getSession();
  if (!session) return { erreur: NextResponse.json({ error: "Non authentifié" }, { status: 401 }) };
  const sien = session.operateurId === id;
  const direction = aLaPermission(session.role, "operateurs");
  if (!sien && !direction) {
    return { erreur: NextResponse.json({ error: "Ce ne sont pas vos jours." }, { status: 403 }) };
  }
  return { session, sien };
}

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const garde = await autorise(id);
  if (garde.erreur) return garde.erreur;
  const url = new URL(request.url);
  const depuis = url.searchParams.get("depuis") ?? jourParis(new Date());
  const jusqua = url.searchParams.get("jusqua") ?? undefined;
  return NextResponse.json({ indisponibilites: await indisponibilitesOperateur(id, depuis, jusqua) });
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const garde = await autorise(id);
  if (garde.erreur) return garde.erreur;
  const body = await request.json().catch(() => null);
  if (!body) return NextResponse.json({ error: "Requête invalide" }, { status: 400 });

  const resultat = await poserIndisponibilite({
    operateurId: id,
    jour: String(body.jour ?? ""),
    heure: body.heure == null || body.heure === "" ? null : String(body.heure),
    motif: body.motif == null ? null : String(body.motif),
  });
  if (!resultat.ok) return NextResponse.json({ error: resultat.erreur }, { status: 400 });

  await journaliser({
    acteur: garde.session!,
    action: "INDISPONIBILITE_POSEE",
    entite: "Operateur",
    entiteId: id,
    details: `${body.jour}${body.heure ? ` à ${body.heure}` : " (journée)"}${body.motif ? ` — ${body.motif}` : ""}`,
  });
  return NextResponse.json(resultat.valeur, { status: 201 });
}
