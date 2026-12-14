import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { aLaPermission } from "@/lib/permissions";
import { creerEntreprise, listerEntreprises } from "@/lib/entreprises";
import { journaliser } from "@/lib/audit";

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  if (!aLaPermission(session.role, "pro")) return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
  return NextResponse.json(await listerEntreprises());
}

export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  if (!aLaPermission(session.role, "pro")) return NextResponse.json({ error: "Accès refusé" }, { status: 403 });

  const corps = await request.json().catch(() => null);
  if (!corps) return NextResponse.json({ error: "Requête illisible" }, { status: 400 });

  const resultat = await creerEntreprise(corps, session.email);
  if (!resultat.ok) return NextResponse.json({ error: resultat.erreur }, { status: 400 });

  await journaliser({
    acteur: session,
    action: "ESPACE_PRO_CREE",
    entite: "Entreprise",
    entiteId: resultat.valeur.id,
    details: String(corps.raisonSociale ?? ""),
  });
  return NextResponse.json(resultat.valeur, { status: 201 });
}
