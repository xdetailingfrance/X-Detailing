import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { aLaPermission } from "@/lib/permissions";
import { modifierSite, retirerSite } from "@/lib/entreprises";
import { journaliser } from "@/lib/audit";

/**
 * Un site d'intervention, vu de la direction.
 *
 * L'identifiant de la société est repris de l'URL mais il n'est pas cru
 * sur parole : les fonctions appelées vérifient que le site lui appartient
 * avant d'écrire quoi que ce soit.
 */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string; siteId: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  if (!aLaPermission(session.role, "pro")) return NextResponse.json({ error: "Accès refusé" }, { status: 403 });

  const { id, siteId } = await params;
  const corps = await request.json().catch(() => null);
  if (!corps) return NextResponse.json({ error: "Requête illisible" }, { status: 400 });

  const resultat = await modifierSite(id, siteId, {
    libelle: corps.libelle ?? null,
    adresse: String(corps.adresse ?? ""),
    ville: String(corps.ville ?? ""),
    codePostal: corps.codePostal ?? null,
    contactSurPlace: corps.contactSurPlace ?? null,
    instructions: corps.instructions ?? null,
  });
  if (!resultat.ok) return NextResponse.json({ error: resultat.erreur }, { status: 400 });

  await journaliser({
    acteur: session,
    action: "SITE_PRO_MODIFIE",
    entite: "Entreprise",
    entiteId: id,
    details: `Site ${siteId}`,
  });
  return NextResponse.json({ ok: true });
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string; siteId: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  if (!aLaPermission(session.role, "pro")) return NextResponse.json({ error: "Accès refusé" }, { status: 403 });

  const { id, siteId } = await params;
  const resultat = await retirerSite(id, siteId);
  if (!resultat.ok) return NextResponse.json({ error: resultat.erreur }, { status: 400 });

  await journaliser({
    acteur: session,
    action: "SITE_PRO_RETIRE",
    entite: "Entreprise",
    entiteId: id,
    details: resultat.valeur.archive ? `Site ${siteId} archivé (rendez-vous attachés)` : `Site ${siteId} supprimé`,
  });
  return NextResponse.json(resultat.valeur);
}
