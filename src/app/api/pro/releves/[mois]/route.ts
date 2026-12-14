import { contextePro, contratApplicable } from "@/lib/espacePro";
import { aLaPermissionPro } from "@/lib/permissions";
import { dossierFacturesDuMois, genererRelevePdf, releveCsv, releveDuMois } from "@/lib/relevePro";

/**
 * Le relevé d'un mois : PDF, CSV, ou le dossier des factures.
 *
 * Trois formats sur une seule route, parce que c'est une seule lecture —
 * celle du mois de SA société, filtrée par la porte unique.
 */
export async function GET(request: Request, { params }: { params: Promise<{ mois: string }> }) {
  const ctx = await contextePro();
  if (!ctx) return new Response("Non authentifié", { status: 401 });
  if (ctx.role !== "DIRECTION" && !aLaPermissionPro(ctx.role, "factures")) {
    return new Response("Accès refusé", { status: 403 });
  }

  const { mois } = await params;
  if (!/^\d{4}-\d{2}$/.test(mois)) return new Response("Mois invalide", { status: 400 });

  const contrat = await contratApplicable(ctx.entrepriseId);
  const releve = await releveDuMois(ctx.entrepriseId, mois, contrat?.tauxTva ?? 0.2);
  if (!releve) return new Response("Introuvable", { status: 404 });

  const format = new URL(request.url).searchParams.get("format") ?? "pdf";
  const base = `Releve-${mois}-${releve.raisonSociale.replace(/[^\w-]/g, "")}`;
  const entetes = { "Cache-Control": "private, no-store" };

  if (format === "csv") {
    return new Response(releveCsv(releve), {
      headers: {
        ...entetes,
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${base}.csv"`,
      },
    });
  }

  if (format === "factures") {
    const dossier = await dossierFacturesDuMois(releve);
    if (!dossier) return new Response("Aucune facture sur ce mois", { status: 404 });
    return new Response(dossier as BodyInit, {
      headers: {
        ...entetes,
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="Factures-${mois}.pdf"`,
      },
    });
  }

  const pdf = await genererRelevePdf(releve);
  return new Response(pdf as BodyInit, {
    headers: {
      ...entetes,
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${base}.pdf"`,
    },
  });
}
