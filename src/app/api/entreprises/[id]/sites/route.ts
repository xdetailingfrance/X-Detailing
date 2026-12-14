import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { aLaPermission } from "@/lib/permissions";
import { ajouterSite } from "@/lib/entreprises";

/** Ajouter un site d'intervention à une société. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  if (!aLaPermission(session.role, "pro")) return NextResponse.json({ error: "Accès refusé" }, { status: 403 });

  const { id } = await params;
  const corps = await request.json().catch(() => null);
  if (!corps) return NextResponse.json({ error: "Requête illisible" }, { status: 400 });

  const resultat = await ajouterSite(id, {
    libelle: String(corps.libelle ?? ""),
    adresse: String(corps.adresse ?? ""),
    ville: String(corps.ville ?? ""),
    codePostal: corps.codePostal ?? null,
    contactSurPlace: corps.contactSurPlace ?? null,
    instructions: corps.instructions ?? null,
  });
  if (!resultat.ok) return NextResponse.json({ error: resultat.erreur }, { status: 400 });
  return NextResponse.json(resultat.valeur, { status: 201 });
}
