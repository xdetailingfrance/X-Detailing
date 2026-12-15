/**
 * Le passage de la base au document.
 *
 * Isolé des deux routes qui l'appellent — celle de la direction et celle
 * du client — pour qu'elles impriment exactement le même contrat : deux
 * conversions séparées finiraient par diverger, et un client comparerait
 * son exemplaire à celui de la maison.
 */
import { db } from "@/lib/db";
import { genererContratPdf, type ContratImprimable, type SocieteImprimable } from "@/lib/contratPdf";

export async function contratEnPdf(contratId: string): Promise<{ pdf: Uint8Array; nom: string } | null> {
  const contrat = await db.contrat.findUnique({
    where: { id: contratId },
    include: {
      entreprise: true,
      tarifs: { include: { pack: { select: { nom: true } } }, orderBy: { prixHt: "asc" } },
      supplements: { orderBy: { libelle: "asc" } },
    },
  });
  if (!contrat) return null;

  const imprimable: ContratImprimable = {
    version: contrat.version,
    statut: contrat.statut,
    dateDebut: contrat.dateDebut,
    dateFin: contrat.dateFin,
    dureeMois: contrat.dureeMois,
    tacitReconduction: contrat.tacitReconduction,
    preavisJours: contrat.preavisJours,
    exclusivite: contrat.exclusivite,
    perimetreExclusivite: contrat.perimetreExclusivite,
    clauseExclusivite: contrat.clauseExclusivite,
    remiseDureePourcent: Number(contrat.remiseDureePourcent),
    modeValidation: contrat.modeValidation,
    delaiMinHeures: contrat.delaiMinHeures,
    horizonJours: contrat.horizonJours,
    annulationGratuiteHeures: contrat.annulationGratuiteHeures,
    annulationPourcent: contrat.annulationPourcent,
    echeanceJours: contrat.echeanceJours,
    tauxTva: Number(contrat.tauxTva),
    volumeMensuel: contrat.volumeMensuel,
    tamponTrajetMinutes: contrat.tamponTrajetMinutes,
    signeLe: contrat.signeLe,
    signataire: contrat.signataire,
    signatureDataUrl: contrat.signatureDataUrl,
    contresigneLe: contrat.contresigneLe,
    contresignataire: contrat.contresignataire,
    contresignatureDataUrl: contrat.contresignatureDataUrl,
    clausesJuridiques: contrat.clausesJuridiques,
    tarifs: contrat.tarifs.map((t) => ({
      packNom: t.pack.nom,
      categorie: t.categorie,
      prixHt: t.prixHt.toNumber(),
      dureeMinutes: t.dureeMinutes,
    })),
    supplements: contrat.supplements.map((s) => ({ libelle: s.libelle, prixHt: s.prixHt.toNumber() })),
  };

  const societe: SocieteImprimable = {
    raisonSociale: contrat.entreprise.raisonSociale,
    siret: contrat.entreprise.siret,
    tvaIntra: contrat.entreprise.tvaIntra,
    adresseSiege: contrat.entreprise.adresseSiege,
    codePostalSiege: contrat.entreprise.codePostalSiege,
    villeSiege: contrat.entreprise.villeSiege,
  };

  const pdf = await genererContratPdf(imprimable, societe);
  const nom = `Contrat ${contrat.entreprise.raisonSociale} v${contrat.version}.pdf`.replace(/[/\\]/g, "-");
  return { pdf, nom };
}
