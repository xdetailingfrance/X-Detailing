import Link from "next/link";
import { dateParis, formatParis, heureParis, jourParis } from "@/lib/heure";
import { dureeLisible } from "@/lib/heure";
import { COULEUR_ETAT, LIBELLE_ETAT, etatSimple } from "@/lib/statutLisible";
import type { StatutRendezVous } from "@/lib/types";

/**
 * Planning en grille horaire, repris du calendrier de réservation du site :
 * les heures à gauche, les jours en colonnes, les rendez-vous posés sur
 * leur créneau.
 *
 * La liste par jour qui existait avant disait QUI et QUAND, mais pas ce
 * qu'il restait de libre : il fallait compter de tête pour savoir si une
 * journée tenait encore un rendez-vous. Une grille le montre.
 *
 * Sur téléphone, la grille devient une liste par jour — six colonnes de
 * 40 pixels ne se lisent pas, et c'est l'écran que l'opérateur a en main.
 */

export type RdvPlanning = {
  id: string;
  dateHeure: Date;
  dureeMinutes: number;
  statut: StatutRendezVous;
  prixTotal: number;
  client: { prenom: string; nom: string };
  vehicule: { categorie: string; marque: string | null } | null;
  adresse: { ville: string };
  pack: { nom: string };
  /** Société professionnelle, quand le rendez-vous en vient. */
  entreprise?: { id: string; raisonSociale: string; logoUrl: string | null } | null;
};

function Carte({ rdv, compact }: { rdv: RdvPlanning; compact?: boolean }) {
  const etat = etatSimple(rdv.statut);
  const vehicule = rdv.vehicule
    ? rdv.vehicule.marque || rdv.vehicule.categorie.toLowerCase()
    : "véhicule non précisé";

  return (
    <Link
      href={`/back-office/rendez-vous/${rdv.id}`}
      className="bo-creneau block rounded-lg px-2.5 py-2 text-xs"
      style={{ ["--teinte" as string]: COULEUR_ETAT[etat] }}
    >
      {/* Le texte passe à la ligne au lieu d'être coupé : un nom de client
          tronqué à « Mélanie… » oblige à ouvrir la fiche pour savoir de qui
          il s'agit, ce qui annule l'intérêt du planning. */}
      <span className="flex items-start gap-1.5">
        <span
          aria-hidden
          className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full"
          style={{ background: COULEUR_ETAT[etat] }}
        />
        <span className="font-medium leading-snug">
          {/* Pour un professionnel, c'est la société qu'on reconnaît, pas le
              nom du contact : c'est elle qui réserve et qui paie. */}
          {rdv.entreprise ? rdv.entreprise.raisonSociale : `${rdv.client.prenom} ${rdv.client.nom}`}
        </span>
      </span>
      {rdv.entreprise && (
        <span className="mt-1 inline-block rounded-full border border-[var(--accent)]/50 px-1.5 py-px text-[9px] font-semibold uppercase tracking-wider text-[var(--accent-clair)]">
          Pro
        </span>
      )}
      <span className="mt-0.5 block leading-snug text-[var(--muted)]">{rdv.pack.nom}</span>
      <span className="block leading-snug text-[var(--muted)]">{vehicule}</span>
      <span className="block leading-snug text-[var(--muted)]">{rdv.adresse.ville}</span>
      {!compact && (
        <span className="mt-1 block text-[10px] uppercase tracking-wide text-[var(--muted)]">
          {LIBELLE_ETAT[etat]} · {dureeLisible(rdv.dureeMinutes)}
        </span>
      )}
    </Link>
  );
}

export default function PlanningSemaine({
  jours,
  heures,
  rendezVous,
  aujourdhui,
}: {
  /** Jours affichés, au format AAAA-MM-JJ. */
  jours: string[];
  /** Heures de la grille, au format HH:MM. */
  heures: string[];
  rendezVous: RdvPlanning[];
  aujourdhui: string;
}) {
  // Un rendez-vous hors créneau standard (replacé à la main) ne doit pas
  // disparaître de la grille : il est rattaché à l'heure la plus proche
  // en dessous, sinon on planifie par-dessus sans le voir.
  const creneau = (rdv: RdvPlanning) => {
    const h = heureParis(rdv.dateHeure);
    const exact = heures.indexOf(h);
    if (exact !== -1) return heures[exact];
    const minutes = (v: string) => Number(v.slice(0, 2)) * 60 + Number(v.slice(3, 5));
    const m = minutes(h);
    let choisi = heures[0];
    for (const candidat of heures) if (minutes(candidat) <= m) choisi = candidat;
    return choisi;
  };

  const parCase = new Map<string, RdvPlanning[]>();
  for (const r of rendezVous) {
    const cle = `${jourParis(r.dateHeure)}|${creneau(r)}`;
    if (!parCase.has(cle)) parCase.set(cle, []);
    parCase.get(cle)!.push(r);
  }

  return (
    <>
      {/* Ordinateur : la grille horaire. */}
      <div className="hidden overflow-x-auto md:block">
        <div
          className="grid min-w-[1000px] gap-px rounded-2xl border border-[var(--border)] bg-[var(--border)]"
          style={{ gridTemplateColumns: `3.75rem repeat(${jours.length}, minmax(0, 1fr))` }}
        >
          <div className="bg-[var(--surface)] p-2" />
          {jours.map((j) => {
            const estAujourdhui = j === aujourdhui;
            return (
              <div
                key={j}
                className={`bg-[var(--surface)] p-2 text-center ${estAujourdhui ? "text-[var(--accent-clair)]" : ""}`}
              >
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em]">
                  {formatParis(dateParis(j, "12:00"), { weekday: "short" })}
                </p>
                <p className="text-xs text-[var(--muted)]">
                  {formatParis(dateParis(j, "12:00"), { day: "numeric", month: "short" })}
                </p>
              </div>
            );
          })}

          {heures.map((h) => (
            <div key={h} className="contents">
              <div className="bg-[var(--surface)] p-2 text-right text-xs tabular-nums text-[var(--muted)]">
                {h}
              </div>
              {jours.map((j) => {
                const dedans = parCase.get(`${j}|${h}`) ?? [];
                return (
                  <div
                    key={`${j}-${h}`}
                    className={`min-h-[84px] bg-[var(--surface)] p-1.5 ${
                      j === aujourdhui ? "bg-[var(--surface-2)]" : ""
                    }`}
                  >
                    {dedans.length === 0 ? (
                      <span className="sr-only">Libre</span>
                    ) : (
                      <div className="flex flex-col gap-1.5">
                        {dedans.map((r) => (
                          <Carte key={r.id} rdv={r} compact />
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      {/* Téléphone : une liste par jour, seuls les jours occupés. */}
      <div className="flex flex-col gap-3 md:hidden">
        {jours.map((j) => {
          const duJour = rendezVous
            .filter((r) => jourParis(r.dateHeure) === j)
            .sort((a, b) => a.dateHeure.getTime() - b.dateHeure.getTime());
          if (duJour.length === 0) return null;
          return (
            <div key={j} className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3">
              <p
                className={`text-xs font-semibold uppercase tracking-[0.14em] ${
                  j === aujourdhui ? "text-[var(--accent-clair)]" : "text-[var(--muted)]"
                }`}
              >
                {formatParis(dateParis(j, "12:00"), { weekday: "long", day: "numeric", month: "long" })}
              </p>
              <div className="mt-2 flex flex-col gap-2">
                {duJour.map((r) => (
                  <div key={r.id} className="flex gap-2">
                    <span className="w-12 shrink-0 pt-2 text-xs tabular-nums text-[var(--muted)]">
                      {heureParis(r.dateHeure)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <Carte rdv={r} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
        {rendezVous.length === 0 && (
          <p className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 text-sm text-[var(--muted)]">
            Aucun rendez-vous sur cette période.
          </p>
        )}
      </div>
    </>
  );
}
