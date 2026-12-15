import { NextResponse } from "next/server";
import { contextePro, modifierSitePro, retirerSitePro } from "@/lib/espacePro";
import { aLaPermissionPro } from "@/lib/permissions";
import { journaliser } from "@/lib/audit";

async function autoriser() {
  const ctx = await contextePro();
  if (!ctx) return { erreur: NextResponse.json({ error: "Non authentifié" }, { status: 401 }) };
  if (ctx.lectureSeule) return { erreur: NextResponse.json({ error: "Mode aperçu" }, { status: 403 }) };
  if (ctx.role !== "DIRECTION" && !aLaPermissionPro(ctx.role, "sites")) {
    return { erreur: NextResponse.json({ error: "Accès refusé" }, { status: 403 }) };
  }
  return { ctx };
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { ctx, erreur } = await autoriser();
  if (erreur || !ctx) return erreur;

  const { id } = await params;
  const corps = await request.json().catch(() => null);
  if (!corps) return NextResponse.json({ error: "Requête illisible" }, { status: 400 });

  const resultat = await modifierSitePro(ctx, id, {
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
    action: "SITE_PRO_MODIFIE",
    entite: "Entreprise",
    entiteId: ctx.entrepriseId,
    details: `Site ${id}`,
  });
  return NextResponse.json({ ok: true });
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { ctx, erreur } = await autoriser();
  if (erreur || !ctx) return erreur;

  const { id } = await params;
  const resultat = await retirerSitePro(ctx, id);
  if (!resultat.ok) return NextResponse.json({ error: resultat.erreur }, { status: 400 });

  await journaliser({
    acteur: { sub: ctx.utilisateurId, email: ctx.email },
    action: "SITE_PRO_RETIRE",
    entite: "Entreprise",
    entiteId: ctx.entrepriseId,
    details: resultat.valeur.archive ? `Site ${id} archivé` : `Site ${id} supprimé`,
  });
  return NextResponse.json(resultat.valeur);
}
