import { NextResponse } from "next/server";
import { contextePro, contratApplicable, dernierContrat } from "@/lib/espacePro";
import { aLaPermissionPro } from "@/lib/permissions";
import { signerContrat } from "@/lib/entreprises";
import { journaliser } from "@/lib/audit";

export async function GET() {
  const ctx = await contextePro();
  if (!ctx) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  if (ctx.role !== "DIRECTION" && !aLaPermissionPro(ctx.role, "contrat")) {
    return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
  }
  const contrat = (await contratApplicable(ctx.entrepriseId)) ?? (await dernierContrat(ctx.entrepriseId));
  return NextResponse.json({ contrat });
}

/**
 * Signature du contrat par le responsable.
 *
 * La signature ne conditionne pas la réservation — elle la formalise. Un
 * client en période de test réserve déjà, c'est tout l'intérêt.
 */
export async function POST(request: Request) {
  const ctx = await contextePro();
  if (!ctx) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  if (ctx.lectureSeule) return NextResponse.json({ error: "Mode aperçu" }, { status: 403 });
  if (ctx.role !== "PRO_RESPONSABLE") {
    return NextResponse.json({ error: "Seul le responsable signe le contrat." }, { status: 403 });
  }

  const corps = (await request.json().catch(() => null)) as { signataire?: string; signature?: string } | null;
  const contrat = (await contratApplicable(ctx.entrepriseId)) ?? (await dernierContrat(ctx.entrepriseId));
  if (!contrat) return NextResponse.json({ error: "Aucun contrat à signer." }, { status: 404 });
  if (contrat.signeLe) return NextResponse.json({ error: "Contrat déjà signé." }, { status: 409 });

  const signature = await signerContrat(
    contrat.id,
    String(corps?.signataire ?? ""),
    String(corps?.signature ?? "")
  );
  if (!signature.ok) return NextResponse.json({ error: signature.erreur }, { status: 400 });

  await journaliser({
    acteur: { sub: ctx.utilisateurId, email: ctx.email },
    action: "CONTRAT_SIGNE",
    entite: "Contrat",
    entiteId: contrat.id,
    details: `Version ${contrat.version} — ${corps?.signataire}`,
  });
  return NextResponse.json({ ok: true });
}
