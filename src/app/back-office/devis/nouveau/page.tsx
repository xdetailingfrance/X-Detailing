import { listerFormulesAVendre, listerOptionsActives } from "@/lib/queries";
import NouveauDevisForm from "./NouveauDevisForm";
import RetourArriere from "@/components/backoffice/RetourArriere";

export const dynamic = "force-dynamic";

export default async function NouveauDevisPage() {
  const packs = await listerFormulesAVendre();
  const options = await listerOptionsActives();

  return (
    <div className="flex flex-col gap-6">
      <RetourArriere versHref="/back-office/devis" versLibelle="Devis" />
      <h1 className="text-xl md:text-2xl font-semibold">Nouveau devis</h1>
      <NouveauDevisForm
        packs={packs.map((p) => ({ id: p.id, nom: p.nom, tarifs: p.tarifs }))}
        options={options.map((o) => ({ ...o, prix: o.prix.toString() }))}
      />
    </div>
  );
}

