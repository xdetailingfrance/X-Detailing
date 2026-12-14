import { contextePro, rendezVousPro } from "@/lib/espacePro";
import { factureParId } from "@/lib/facturation";
import { genererFacturePdf, nomFichierFacture } from "@/lib/facturePdf";
import { aLaPermissionPro } from "@/lib/permissions";

/**
 * Le PDF d'une facture, pour la société qui la doit.
 *
 * Deux vérifications, dans cet ordre : le compte a-t-il le droit de voir
 * les factures, et ce rendez-vous appartient-il bien à SA société. La
 * seconde passe par la porte unique, qui filtre sur la session : changer
 * l'identifiant dans l'URL mène à un 404.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await contextePro();
  if (!ctx) return new Response("Non authentifié", { status: 401 });
  if (ctx.role !== "DIRECTION" && !aLaPermissionPro(ctx.role, "factures")) {
    return new Response("Accès refusé", { status: 403 });
  }

  const { id } = await params;
  const rdv = await rendezVousPro(ctx, id);
  if (!rdv || !rdv.numeroFacture) return new Response("Introuvable", { status: 404 });

  const facture = await factureParId(id);
  if (!facture) return new Response("Introuvable", { status: 404 });

  const pdf = await genererFacturePdf(facture);
  return new Response(pdf as BodyInit, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${nomFichierFacture(facture)}"`,
      // Une facture ne doit jamais être servie depuis un cache partagé :
      // elle est nominative.
      "Cache-Control": "private, no-store",
    },
  });
}
