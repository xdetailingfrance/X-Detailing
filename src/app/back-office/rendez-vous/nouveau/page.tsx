import { listerClientsAvecRelations, listerFormulesAVendre, listerOptionsActives } from "@/lib/queries";
import NouveauRdvForm from "./NouveauRdvForm";
import RetourArriere from "@/components/backoffice/RetourArriere";

export const dynamic = "force-dynamic";

export default async function NouveauRdvPage() {
  const clients = (await listerClientsAvecRelations()).slice(0, 100);
  const packs = await listerFormulesAVendre();
  const options = await listerOptionsActives();

    return (
      <div className="flex flex-col gap-6">
        <RetourArriere versHref="/back-office/planning" versLibelle="Planning" />
        <h1 className="text-xl md:text-2xl font-semibold">Nouveau rendez-vous</h1>
        <NouveauRdvForm
          clients={clients}
          packs={packs}
          options={options.map((o) => ({ ...o, prix: o.prix.toString() }))}
        />
      </div>
    );
}

