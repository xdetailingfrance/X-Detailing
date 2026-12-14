import { redirect } from "next/navigation";
import Link from "next/link";
import { contextePro, rendezVousDeLEntreprise, vehiculesDeLEntreprise } from "@/lib/espacePro";
import { aLaPermissionPro } from "@/lib/permissions";
import { euros, ventilerLignes } from "@/lib/pro";
import { libelleDateHeure } from "@/lib/heure";
import { Carte, Rubrique, Titre, Vide } from "@/components/pro/ui";

/**
 * La flotte, et son historique.
 *
 * Classée par plaque : c'est ainsi qu'un concessionnaire cherche — « la
 * Juke, elle est passée quand ? ».
 */
export default async function VehiculesPro() {
  const ctx = await contextePro();
  if (!ctx) return null;
  if (ctx.role !== "DIRECTION" && !aLaPermissionPro(ctx.role, "planning")) redirect("/espace-pro/factures");

  const [vehicules, rendezVous] = await Promise.all([
    vehiculesDeLEntreprise(ctx),
    rendezVousDeLEntreprise(ctx, { statut: { not: "ANNULE" } }),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <Titre titre="Véhicules" sousTitre={`${vehicules.length} véhicule${vehicules.length > 1 ? "s" : ""} passé${vehicules.length > 1 ? "s" : ""} chez nous`} />

      {vehicules.length === 0 ? (
        <Vide>Aucun véhicule pour l&apos;instant. Le premier sera créé à votre première réservation.</Vide>
      ) : (
        <Rubrique titre="Flotte">
          <div className="flex flex-col gap-3">
            {vehicules.map((vehicule) => {
              const passages = rendezVous.filter((r) => r.vehiculeId === vehicule.id);
              const total = ventilerLignes(
                passages.map((r) => (r.prixHt != null ? Number(r.prixHt) : 0)),
                0.2
              );
              return (
                <Carte key={vehicule.id} className="flex flex-col gap-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div>
                      <p className="text-lg font-medium tabular-nums">{vehicule.immatriculation ?? "Sans plaque"}</p>
                      <p className="text-sm text-[var(--muted)]">
                        {[vehicule.modele, vehicule.marque].filter(Boolean).join(" · ") || "Modèle non précisé"}
                      </p>
                    </div>
                    <p className="text-right text-sm">
                      <span className="block font-medium tabular-nums">{passages.length} passage{passages.length > 1 ? "s" : ""}</span>
                      <span className="block text-xs text-[var(--muted)] tabular-nums">{euros(total.ht)} HT au total</span>
                    </p>
                  </div>
                  {passages.length > 0 && (
                    <ul className="flex flex-col gap-1 border-t border-[var(--border)] pt-3 text-sm">
                      {passages.slice(0, 6).map((r) => (
                        <li key={r.id}>
                          <Link
                            href={`/espace-pro/rendez-vous/${r.id}`}
                            className="flex flex-wrap justify-between gap-2 text-[var(--muted)] hover:text-[var(--foreground)]"
                          >
                            <span>{libelleDateHeure(r.dateHeure)} — {r.pack.nom}</span>
                            <span className="tabular-nums">
                              {r.prixHt != null ? `${euros(Number(r.prixHt))} HT` : "—"}
                            </span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </Carte>
              );
            })}
          </div>
        </Rubrique>
      )}
    </div>
  );
}
