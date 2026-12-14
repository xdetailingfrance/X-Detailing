import { NextResponse } from "next/server";
import { contextePro, contratApplicable, dernierContrat } from "@/lib/espacePro";
import { aLaPermissionPro } from "@/lib/permissions";
import { contratEnPdf } from "@/lib/contratImprimable";

/**
 * Son contrat, en PDF.
 *
 * Le contrat servi est TOUJOURS celui de la société portée par la
 * session : aucun identifiant n'est accepté du navigateur, donc aucun
 * contrat d'un autre client ne peut sortir par cette porte.
 */
export async function GET() {
  const ctx = await contextePro();
  if (!ctx) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  if (ctx.role !== "DIRECTION" && !aLaPermissionPro(ctx.role, "contrat")) {
    return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
  }

  const contrat = (await contratApplicable(ctx.entrepriseId)) ?? (await dernierContrat(ctx.entrepriseId));
  if (!contrat) return NextResponse.json({ error: "Aucun contrat" }, { status: 404 });

  const document = await contratEnPdf(contrat.id);
  if (!document) return NextResponse.json({ error: "Contrat introuvable" }, { status: 404 });

  return new NextResponse(document.pdf as BodyInit, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${document.nom}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
