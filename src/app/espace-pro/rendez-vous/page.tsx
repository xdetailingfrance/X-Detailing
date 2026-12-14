import Link from "next/link";
import { redirect } from "next/navigation";
import type { Prisma } from "@/generated/prisma/client";
import { contextePro, rendezVousDeLEntreprise } from "@/lib/espacePro";
import { aLaPermissionPro } from "@/lib/permissions";
import { libelleDateHeure } from "@/lib/heure";
import { euros } from "@/lib/pro";
import { EtatRdv, Rubrique, Titre, Vide } from "@/components/pro/ui";

/** Tous les rendez-vous de la société, du plus récent au plus ancien. */
export default async function RendezVousPro({
  searchParams,
}: {
  searchParams: Promise<{ etat?: string }>;
}) {
  const ctx = await contextePro();
  if (!ctx) return null;
  if (ctx.role !== "DIRECTION" && !aLaPermissionPro(ctx.role, "planning")) redirect("/espace-pro/factures");

  const { etat } = await searchParams;
  const filtres: Prisma.RendezVousWhereInput =
    etat === "a-venir"
      ? { dateHeure: { gte: new Date() }, statut: { notIn: ["ANNULE", "TERMINE"] } }
      : etat === "termines"
        ? { statut: "TERMINE" }
        : {};
  const liste = await rendezVousDeLEntreprise(ctx, filtres);

  const onglets = [
    { cle: "", libelle: "Tous" },
    { cle: "a-venir", libelle: "À venir" },
    { cle: "termines", libelle: "Terminés" },
  ];

  return (
    <div className="flex flex-col gap-6">
      <Titre titre="Mes rendez-vous" sousTitre={`${liste.length} rendez-vous`} />

      <div className="flex gap-2">
        {onglets.map((o) => (
          <Link
            key={o.cle}
            href={o.cle ? `/espace-pro/rendez-vous?etat=${o.cle}` : "/espace-pro/rendez-vous"}
            className={`bo-bouton ${(etat ?? "") === o.cle ? "border-[var(--accent)] text-[var(--accent-clair)]" : ""}`}
          >
            {o.libelle}
          </Link>
        ))}
      </div>

      <Rubrique titre="Historique">
        {liste.length === 0 ? (
          <Vide>Rien à afficher pour ce filtre.</Vide>
        ) : (
          <div className="flex flex-col gap-2">
            {liste.map((rdv) => (
              <Link
                key={rdv.id}
                href={`/espace-pro/rendez-vous/${rdv.id}`}
                className="bo-creneau flex flex-wrap items-center justify-between gap-3 rounded-xl p-3"
              >
                <span className="flex min-w-0 flex-col">
                  <span className="font-medium">{libelleDateHeure(rdv.dateHeure)}</span>
                  <span className="truncate text-xs text-[var(--muted)]">
                    {rdv.vehicule.immatriculation ?? "Véhicule"}
                    {rdv.vehicule.modele ? ` · ${rdv.vehicule.modele}` : ""} — {rdv.pack.nom}
                  </span>
                </span>
                <span className="flex items-center gap-4">
                  <span className="text-right text-sm tabular-nums">
                    {rdv.prixHt != null ? (
                      <>
                        <span className="block font-medium">{euros(Number(rdv.prixHt))} HT</span>
                        <span className="block text-xs text-[var(--muted)]">{euros(Number(rdv.prixTotal))} TTC</span>
                      </>
                    ) : (
                      <span className="text-[var(--muted)]">—</span>
                    )}
                  </span>
                  <EtatRdv statut={rdv.statut} />
                </span>
              </Link>
            ))}
          </div>
        )}
      </Rubrique>
    </div>
  );
}
