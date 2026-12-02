import { notFound } from "next/navigation";
import { rendezVousParToken } from "@/lib/workflow";
import { factureParId } from "@/lib/facturation";
import { genererFacturePdf, nomFichierFacture } from "@/lib/facturePdf";

/**
 * Téléchargement du PDF de facture par le client.
 *
 * Le PDF ne voyage plus en pièce jointe : un fichier attaché expédié depuis
 * un domaine jeune sur IP partagée faisait partir la facture en
 * indésirables, alors que les autres messages arrivaient. Le client venait
 * donc de toute façon sur cette page — autant qu'il y trouve le vrai
 * document plutôt que l'impression du navigateur.
 *
 * Accès par le jeton de suivi, non devinable, comme la page elle-même.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const rdv = await rendezVousParToken(token);
  if (!rdv) notFound();

  const facture = await factureParId(rdv.id);
  if (!facture) notFound();

  const pdf = await genererFacturePdf(facture);
  return new Response(pdf as BodyInit, {
    headers: {
      "Content-Type": "application/pdf",
      // `attachment` : le navigateur enregistre au lieu d'afficher, et le
      // fichier porte le numéro de facture plutôt qu'une suite d'octets.
      "Content-Disposition": `attachment; filename="${nomFichierFacture(facture)}"`,
      // Une facture ne change pas : inutile de la régénérer à chaque clic,
      // mais elle reste privée, donc jamais de cache partagé.
      "Cache-Control": "private, max-age=3600",
    },
  });
}
