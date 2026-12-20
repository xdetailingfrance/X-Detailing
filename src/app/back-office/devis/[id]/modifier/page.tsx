import { notFound, redirect } from "next/navigation";
import { listerFormulesAVendre, listerOptionsActives } from "@/lib/queries";
import { trouverDevis } from "@/lib/devis";
import NouveauDevisForm from "../../nouveau/NouveauDevisForm";
import RetourArriere from "@/components/backoffice/RetourArriere";

export const dynamic = "force-dynamic";

/**
 * Reprendre un devis déjà écrit.
 *
 * Même formulaire que la création : seule la destination change. Un devis
 * dont l'acompte est payé, ou devenu rendez-vous, n'arrive pas jusqu'ici —
 * on renvoie sur sa fiche, qui dit pourquoi.
 */
export default async function ModifierDevisPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const devis = await trouverDevis(id);
  if (!devis) notFound();
  if (devis.statut === "ACOMPTE_PAYE" || devis.statut === "RDV_CREE") {
    redirect(`/back-office/devis/${id}`);
  }

  const [packs, options] = await Promise.all([listerFormulesAVendre(), listerOptionsActives()]);

  return (
    <div className="flex flex-col gap-6">
      <RetourArriere versHref={`/back-office/devis/${id}`} versLibelle="Devis" />
      <h1 className="text-xl md:text-2xl font-semibold">
        Modifier le devis {devis.numeroDevis ?? "(brouillon)"}
      </h1>
      <NouveauDevisForm
        packs={packs.map((p) => ({ id: p.id, nom: p.nom, tarifs: p.tarifs }))}
        options={options.map((o) => ({ ...o, prix: o.prix.toString() }))}
        devis={{
          id: devis.id,
          typeClient: devis.typeClient,
          nomClient: devis.nomClient,
          telephoneClient: devis.telephoneClient,
          emailClient: devis.emailClient,
          raisonSociale: devis.raisonSociale,
          adresse: devis.adresse,
          ville: devis.ville,
          codePostal: devis.codePostal,
          vehiculeDescription: devis.vehiculeDescription,
          categorieVehicule: devis.categorieVehicule,
          packId: devis.packId,
          optionIds: devis.optionIds,
          remisePourcent: Number(devis.remisePourcent),
          fraisDeplacement: Number(devis.fraisDeplacement),
          avecAcompte: devis.avecAcompte,
          prixNegocie: devis.prixNegocie,
          dureeMois: devis.dureeMois,
          lignes: devis.lignes,
          precisions: devis.precisions,
          numeroDevis: devis.numeroDevis,
          statut: devis.statut,
        }}
      />
    </div>
  );
}
