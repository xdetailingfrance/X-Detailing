import { NextResponse } from "next/server";
import { contextePro } from "@/lib/espacePro";
import { retirerAcces } from "@/lib/entreprises";
import { aLaPermissionPro } from "@/lib/permissions";
import { journaliser } from "@/lib/audit";

/** Retirer un accès, uniquement dans sa propre société. */
export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await contextePro();
  if (!ctx) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  if (ctx.lectureSeule) return NextResponse.json({ error: "Mode aperçu" }, { status: 403 });
  if (ctx.role !== "DIRECTION" && !aLaPermissionPro(ctx.role, "equipe")) {
    return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
  }

  const { id } = await params;
  // On ne se retire pas soi-même : la société perdrait son dernier
  // responsable et plus personne ne pourrait inviter.
  if (id === ctx.utilisateurId) {
    return NextResponse.json({ error: "Vous ne pouvez pas retirer votre propre accès." }, { status: 400 });
  }

  const retrait = await retirerAcces(ctx.entrepriseId, id);
  if (!retrait.ok) return NextResponse.json({ error: retrait.erreur }, { status: 404 });

  await journaliser({
    acteur: { sub: ctx.utilisateurId, email: ctx.email },
    action: "ACCES_PRO_RETIRE",
    entite: "Utilisateur",
    entiteId: id,
    details: ctx.entrepriseId,
  });
  return NextResponse.json({ ok: true });
}
