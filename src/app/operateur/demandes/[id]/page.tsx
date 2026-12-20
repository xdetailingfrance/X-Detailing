import Link from "next/link";
import { redirect } from "next/navigation";
import { lireDemande } from "@/lib/alertes";
import { dureeLisible, libelleDateHeure } from "@/lib/heure";
import { getSession } from "@/lib/session";
import Repondre from "./Repondre";

export const dynamic = "force-dynamic";

// Un lavage proposé, ouvert depuis l'e-mail par un laveur sans l'application.
export default async function DemandePage({ params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session?.operateurId) redirect("/login");
  const { id } = await params;
  const d = await lireDemande(id, session.operateurId);
  if (d?.etat === "A_MOI") redirect(`/operateur/rendez-vous/${id}`);

  return (
    <div className="flex max-w-xl flex-col gap-5">
      {d?.etat === "LIBRE" ? (
        <>
          <h1 className="text-2xl font-semibold">Un lavage à {d.ville}</h1>
          <div className="flex flex-col gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4">
            <p className="text-lg font-medium">{libelleDateHeure(d.dateHeure)}</p>
            <p>{d.prestation} · {dureeLisible(d.dureeMinutes)}</p>
            <p className="text-[var(--muted)]">{[d.vehicule, ...d.options].filter(Boolean).join(" · ")}</p>
            <p className="text-[var(--muted)]">{[d.codePostal, d.ville].filter(Boolean).join(" ")}{d.distanceKm != null && ` · à ${d.distanceKm} km de chez vous`}</p>
          </div>
          <Repondre id={id} />
        </>
      ) : (
        <>
          <h1 className="text-2xl font-semibold">{d?.etat === "PRISE" ? "Déjà pris" : "Plus à prendre"}</h1>
          <p className="text-[var(--muted)]">{d?.etat === "PRISE" ? "Un collègue a accepté ce lavage avant vous." : "Ce lavage n'est plus proposé, ou vous avez déjà un rendez-vous à cette heure."}</p>
          <Link href="/operateur" className="text-[var(--accent)]">Retour à ma semaine</Link>
        </>
      )}
    </div>
  );
}
