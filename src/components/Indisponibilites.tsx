"use client";

/*
 * Congés, repos, journées prises : les jours et créneaux où un opérateur ne
 * travaille pas. Le même panneau sert à la direction (pour n'importe quel
 * laveur) et au laveur lui-même ; seule l'adresse de l'API change, et le
 * serveur revérifie de toute façon à qui appartiennent ces jours.
 */
import { useState } from "react";
import { useRouter } from "next/navigation";

export type Blocage = { id: string; jour: string; heure: string | null; motif: string | null };

const JOURS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
const MOIS = [
  "janvier", "février", "mars", "avril", "mai", "juin",
  "juillet", "août", "septembre", "octobre", "novembre", "décembre",
];

/** Midi UTC : le jour civil ne bascule ni à l'heure d'été ni à l'heure d'hiver. */
function midi(jour: string) {
  return new Date(`${jour}T12:00:00.000Z`);
}

function libelleJour(jour: string) {
  const d = midi(jour);
  return `${JOURS[d.getUTCDay()]} ${d.getUTCDate()} ${MOIS[d.getUTCMonth()]}`;
}

export default function Indisponibilites({
  base,
  blocages,
  heuresSemaine,
  heuresSamedi,
  heuresDimanche,
}: {
  /** « /api/operateurs/<id>/indisponibilites ». */
  base: string;
  blocages: Blocage[];
  heuresSemaine: string[];
  heuresSamedi: string[];
  heuresDimanche: string[];
}) {
  const router = useRouter();
  const [jour, setJour] = useState("");
  const [heure, setHeure] = useState("");
  const [motif, setMotif] = useState("");
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [avis, setAvis] = useState<string | null>(null);

  // Les heures proposées sont celles du jour choisi : le samedi ne part pas
  // à 8h30, et le dimanche n'a qu'un départ.
  const heuresDuJour = !jour
    ? []
    : midi(jour).getUTCDay() === 0
      ? heuresDimanche
      : midi(jour).getUTCDay() === 6
        ? heuresSamedi
        : heuresSemaine;

  async function bloquer() {
    if (!jour) return;
    setEnCours(true);
    setErreur(null);
    setAvis(null);
    const res = await fetch(base, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jour, heure: heure || null, motif: motif.trim() || null }),
    });
    const data = await res.json().catch(() => ({}));
    setEnCours(false);
    if (!res.ok) {
      setErreur(data.error ?? "Le blocage n'a pas pu être posé.");
      return;
    }
    if (data.rendezVousPlaces > 0) {
      setAvis(
        `${data.rendezVousPlaces} rendez-vous ${data.rendezVousPlaces > 1 ? "sont" : "est"} déjà ${
          data.rendezVousPlaces > 1 ? "placés" : "placé"
        } sur ce créneau. Ils restent au planning : seul un appel au client peut les déplacer.`
      );
    }
    setJour("");
    setHeure("");
    setMotif("");
    router.refresh();
  }

  async function liberer(id: string) {
    setEnCours(true);
    setErreur(null);
    const res = await fetch(`${base}/${id}`, { method: "DELETE" });
    setEnCours(false);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setErreur(data.error ?? "Le blocage n'a pas pu être levé.");
      return;
    }
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-2 text-sm">
        <label className="flex flex-col gap-1">
          <span className="text-xs text-[var(--muted)]">Jour</span>
          <input
            type="date"
            value={jour}
            onChange={(e) => {
              setJour(e.target.value);
              setHeure("");
            }}
            aria-label="Jour à bloquer"
            className="rounded-md bg-[var(--surface-2)] border border-[var(--border)] px-3 py-2"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-xs text-[var(--muted)]">Créneau</span>
          <select
            value={heure}
            onChange={(e) => setHeure(e.target.value)}
            disabled={!jour}
            aria-label="Créneau à bloquer"
            className="rounded-md bg-[var(--surface-2)] border border-[var(--border)] px-3 py-2 disabled:opacity-40"
          >
            <option value="">Toute la journée</option>
            {heuresDuJour.map((h) => (
              <option key={h} value={h}>
                {h.replace(":", "h")}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-xs text-[var(--muted)]">Motif (facultatif)</span>
          <input
            value={motif}
            onChange={(e) => setMotif(e.target.value)}
            placeholder="Vacances, repos…"
            aria-label="Motif"
            className="w-44 rounded-md bg-[var(--surface-2)] border border-[var(--border)] px-3 py-2"
          />
        </label>
        <button
          type="button"
          onClick={bloquer}
          disabled={enCours || !jour}
          className="rounded-md bg-[var(--accent)] px-4 py-2 font-medium hover:bg-[var(--accent-2)] transition disabled:opacity-50"
        >
          Bloquer
        </button>
      </div>

      {erreur && <p className="text-sm text-[var(--danger)]">{erreur}</p>}
      {avis && <p className="text-sm text-[var(--warning)]">{avis}</p>}

      {blocages.length === 0 ? (
        <p className="text-sm text-[var(--muted)]">
          Aucun jour bloqué. Tant que cette liste est vide, tous les créneaux ouverts restent
          réservables.
        </p>
      ) : (
        <ul className="flex flex-col gap-1 text-sm">
          {blocages.map((b) => (
            <li
              key={b.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-[var(--surface-2)] px-3 py-2"
            >
              <span>
                {libelleJour(b.jour)}
                {" · "}
                <span className="text-[var(--muted)]">
                  {b.heure ? `créneau de ${b.heure.replace(":", "h")}` : "journée entière"}
                  {b.motif ? ` — ${b.motif}` : ""}
                </span>
              </span>
              <button
                type="button"
                onClick={() => liberer(b.id)}
                disabled={enCours}
                className="text-xs text-[var(--muted)] hover:text-[var(--accent)] transition disabled:opacity-50"
              >
                Libérer
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
