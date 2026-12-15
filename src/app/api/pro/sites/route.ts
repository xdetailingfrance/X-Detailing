import { NextResponse } from "next/server";
import { ajouterSitePro, contextePro, sitesDeLEntreprise } from "@/lib/espacePro";
import { aLaPermissionPro } from "@/lib/permissions";
import { journaliser } from "@/lib/audit";

/**
 * Les sites d'intervention, gérés par la société elle-même.
 *
 * Le comptable n'y touche pas : il ne voit ni le planning ni les lieux
 * d'intervention, et ajouter une adresse serait agir sur l'exploitation.
 */
export async function GET() {
  const ctx = await contextePro();
  if (!ctx) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  if (ctx.role !== "DIRECTION" && !aLaPermissionPro(ctx.role, "sites")) {
    return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
  }
  return NextResponse.json(await sitesDeLEntreprise(ctx));
}

export async function POST(request: Request) {
  const ctx = await contextePro();
  if (!ctx) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  if (ctx.lectureSeule) return NextResponse.json({ error: "Mode aperçu" }, { status: 403 });
  if (ctx.role !== "DIRECTION" && !aLaPermissionPro(ctx.role, "sites")) {
    return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
  }

  const corps = await request.json().catch(() => null);
  if (!corps) return NextResponse.json({ error: "Requête illisible" }, { status: 400 });

  const resultat = await ajouterSitePro(ctx, {
    libelle: corps.libelle ?? null,
    adresse: String(corps.adresse ?? ""),
    ville: String(corps.ville ?? ""),
    codePostal: corps.codePostal ?? null,
    contactSurPlace: corps.contactSurPlace ?? null,
    instructions: corps.instructions ?? null,
  });
  if (!resultat.ok) return NextResponse.json({ error: resultat.erreur }, { status: 400 });

  await journaliser({
    acteur: { sub: ctx.utilisateurId, email: ctx.email },
    action: "SITE_PRO_AJOUTE",
    entite: "Entreprise",
    entiteId: ctx.entrepriseId,
    details: `${corps.adresse}, ${corps.ville}`,
  });
  return NextResponse.json(resultat.valeur, { status: 201 });
}
