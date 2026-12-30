import Link from "next/link";
import { redirect } from "next/navigation";
import { contextePro, contratApplicable, rendezVousDeLEntreprise } from "@/lib/espacePro";
import { aLaPermissionPro } from "@/lib/permissions";
import { creneauxDisponibles, heuresDuJour } from "@/lib/disponibilites";
import { decalerJour, formatParis, heureParis, jourParis, dateParis } from "@/lib/heure";
import { Carte, EtatRdv, Rubrique, Titre } from "@/components/pro/ui";

/**
 * Le planning de la société.
 *
 * Trois états, et trois seulement : libre (réservable), occupé (grisé, sans
 * le moindre détail), et les rendez-vous de la société en couleur. Ce que
 * le client ne voit pas ici, le serveur ne l'a pas calculé : les créneaux
 * occupés sont simplement ceux qui ne sont pas revenus libres.
 */
export default async function PlanningPro({
  searchParams,
}: {
  searchParams: Promise<{ depart?: string }>;
}) {
  const ctx = await contextePro();
  if (!ctx) return null;
  if (ctx.role !== "DIRECTION" && !aLaPermissionPro(ctx.role, "planning")) redirect("/espace-pro/factures");

  const { depart } = await searchParams;
  const premier = depart && /^\d{4}-\d{2}-\d{2}$/.test(depart) ? depart : jourParis(new Date());
  const jours = Array.from({ length: 7 }, (_, i) => decalerJour(premier, i));

  const contrat = await contratApplicable(ctx.entrepriseId);
  const duree = contrat?.tarifs.find((t) => t.actif)?.dureeMinutes ?? 120;

  const siens = await rendezVousDeLEntreprise(ctx, {
    dateHeure: { gte: dateParis(premier), lt: dateParis(decalerJour(premier, 7)) },
  });

  const semaine = await Promise.all(
    jours.map(async (jour) => ({
      jour,
      heures: await heuresDuJour(jour),
      libres: contrat
        ? await creneauxDisponibles(jour, duree, undefined, {
            pro: true,
            tamponMinutes: contrat.tamponTrajetMinutes,
            delaiMinimumMinutes: contrat.delaiMinHeures * 60,
            horizonJours: contrat.horizonJours,
          })
        : [],
      siens: siens.filter((r) => jourParis(r.dateHeure) === jour),
    }))
  );

  return (
    <div className="flex flex-col gap-6">
      <Titre
        titre="Planning"
        sousTitre="Les créneaux libres sont réservables. Les créneaux occupés ne sont pas détaillés."
        actions={
          <div className="flex gap-2">
            <Link href={`/espace-pro/planning?depart=${decalerJour(premier, -7)}`} className="bo-bouton">
              ← Semaine
            </Link>
            <Link href="/espace-pro/planning" className="bo-bouton">
              Aujourd&apos;hui
            </Link>
            <Link href={`/espace-pro/planning?depart=${decalerJour(premier, 7)}`} className="bo-bouton">
              Semaine →
            </Link>
          </div>
        }
      />

      <Rubrique titre="Semaine du" aide={formatParis(dateParis(premier, "12:00"), { dateStyle: "long" })}>
        <div className="grid gap-3 md:grid-cols-7">
          {semaine.map(({ jour, heures, libres, siens: duJour }) => (
            <Carte key={jour} className="flex flex-col gap-2">
              <p className="text-xs font-medium capitalize text-[var(--muted)]">
                {formatParis(dateParis(jour, "12:00"), { weekday: "short", day: "numeric", month: "short" })}
              </p>
              {heures.map((heure) => {
                const sien = duJour.find((r) => heureParis(r.dateHeure) === heure);
                if (sien) {
                  return (
                    <Link
                      key={heure}
                      href={`/espace-pro/rendez-vous/${sien.id}`}
                      className="bo-creneau flex flex-col gap-1 rounded-xl p-2 text-xs"
                      style={{ ["--teinte" as string]: "var(--accent)" }}
                    >
                      <span className="font-medium tabular-nums">{heure}</span>
                      <span className="truncate text-[var(--muted)]">
                        {sien.vehicule.immatriculation ?? sien.pack.nom}
                      </span>
                      <EtatRdv statut={sien.statut} />
                    </Link>
                  );
                }
                const libre = libres.includes(heure);
                return libre ? (
                  <Link
                    key={heure}
                    href={`/espace-pro/reserver`}
                    className="rounded-xl border border-[var(--accent)]/40 bg-[var(--accent-2)]/15 p-2 text-xs tabular-nums text-[var(--accent-clair)] transition-colors hover:border-[var(--accent)]"
                  >
                    {heure} · libre
                  </Link>
                ) : (
                  <span
                    key={heure}
                    className="rounded-xl border border-[var(--border)] p-2 text-xs tabular-nums text-[var(--muted)] opacity-50"
                    title="Indisponible"
                  >
                    {heure}
                  </span>
                );
              })}
              {duJour.length === 0 && heures.length === 0 && (
                <span className="text-xs text-[var(--muted)]">Fermé</span>
              )}
            </Carte>
          ))}
        </div>
      </Rubrique>
    </div>
  );
}
