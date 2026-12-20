import { notFound } from "next/navigation";
import { devisAvecRelations } from "@/lib/queries";
import DevisDetailPanel from "./DevisDetailPanel";
import { heureParis, jourParis } from "@/lib/heure";
import RetourArriere from "@/components/backoffice/RetourArriere";

export const dynamic = "force-dynamic";

export default async function DevisDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const devis = await devisAvecRelations(id);
  if (!devis) notFound();

  return (
    <div className="flex max-w-2xl flex-col gap-4">
      <RetourArriere versHref="/back-office/devis" versLibelle="Devis" />
      <DevisDetailPanel
        devisId={devis.id}
        statut={devis.statut}
        nomClient={devis.nomClient}
        telephoneClient={devis.telephoneClient}
        emailClient={devis.emailClient}
        adresse={`${devis.adresse}, ${devis.ville}`}
        vehiculeDescription={devis.vehiculeDescription}
        pack={devis.pack?.nom.trim() ?? null}
        lignes={devis.lignes}
        dureeMois={devis.dureeMois}
        avecAcompte={devis.avecAcompte}
        prixFixe={devis.prixNegocie != null}
        options={devis.options.map((o) => o.nom)}
        prixTotal={devis.prixTotal}
        acompte={devis.acompte}
        token={devis.token}
        rendezVousId={devis.rendezVousId}
        creneauSouhaite={
          devis.dateHeureSouhaitee
            ? `${jourParis(devis.dateHeureSouhaitee)}T${heureParis(devis.dateHeureSouhaitee)}`
            : null
        }
        historique={devis.historique.map((h) => ({ horodatage: h.horodatage.toISOString(), libelle: h.libelle}))}
      />
    </div>
  );
}

