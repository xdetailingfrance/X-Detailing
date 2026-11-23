"use client";

import { useEffect, useState } from "react";
import { decalerJour, formatParis, dateParis, jourParis } from "@/lib/heure";

/**
 * Choix d'un créneau réellement libre, au moment d'établir un devis.
 *
 * Le commercial saisissait une date à la main au moment de convertir le
 * devis, après coup. Il pouvait donc annoncer au client une heure déjà
 * prise, et s'en apercevoir une fois l'acompte encaissé.
 *
 * Les créneaux viennent de l'API publique de réservation : même source que
 * le site, donc mêmes règles — délai minimum, durée de la prestation,
 * créneaux du samedi et du dimanche, rendez-vous déjà posés.
 *
 * Le créneau retenu est PROPOSÉ, pas bloqué. Il est revérifié à
 * l'enregistrement du devis, puis à la conversion.
 */

function prochainsJours(n: number) {
  const jours: { iso: string; jour: string; date: string }[] = [];
  const aujourdhui = jourParis(new Date());
  for (let i = 0; i < n; i++) {
    const iso = decalerJour(aujourdhui, i);
    const midi = dateParis(iso, "12:00");
    jours.push({
      iso,
      jour: i === 0 ? "Auj." : i === 1 ? "Demain" : formatParis(midi, { weekday: "short" }),
      date: formatParis(midi, { day: "numeric", month: "short" }),
    });
  }
  return jours;
}

export type Creneau = { jour: string; heure: string } | null;

export default function ChoixCreneau({
  packId,
  valeur,
  onChange,
}: {
  packId: string;
  valeur: Creneau;
  onChange: (c: Creneau) => void;
}) {
  const [jours] = useState(() => prochainsJours(14));
  const [jour, setJour] = useState(jours[0].iso);
  // Le jour est stocké AVEC ses créneaux, et la liste affichée en est
  // dérivée. Vider l'état au début de l'effet reviendrait à appeler un
  // setState pendant le rendu — ce que la règle react-hooks interdit, et
  // ce qui provoquerait un affichage instable pendant la navigation.
  const [resultat, setResultat] = useState<{ jour: string; creneaux: string[] } | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  useEffect(() => {
    if (!packId) return;
    let annule = false;
    fetch(`/api/reservation/creneaux?packId=${encodeURIComponent(packId)}&jour=${jour}`)
      .then((r) => r.json())
      .then((d) => {
        if (annule) return;
        if (d.error) setErreur(d.error);
        else {
          setErreur(null);
          setResultat({ jour, creneaux: d.creneaux ?? [] });
        }
      })
      .catch(() => !annule && setErreur("Impossible de charger les créneaux. Réessayez."));
    return () => {
      annule = true;
    };
    // La durée dépend du pack : changer de prestation change les créneaux.
  }, [packId, jour]);

  const creneaux = resultat?.jour === jour ? resultat.creneaux : null;

  return (
    <fieldset className="rounded-lg border border-[var(--border)] p-3">
      <legend className="px-1 text-sm font-medium">Créneau proposé au client</legend>
      <p className="mb-3 text-xs text-[var(--muted)]">
        Facultatif. Le créneau est proposé, pas réservé : il est revérifié à la conversion du devis
        en rendez-vous.
      </p>

      <div className="flex gap-2 overflow-x-auto pb-2">
        {jours.map((j) => (
          <button
            key={j.iso}
            type="button"
            onClick={() => setJour(j.iso)}
            className={`shrink-0 rounded-md border px-3 py-2 text-center text-xs ${
              j.iso === jour
                ? "border-[var(--accent)] bg-[var(--accent)]/10 text-[var(--accent)]"
                : "border-[var(--border)] bg-[var(--surface-2)]"
            }`}
          >
            <span className="block font-medium">{j.jour}</span>
            <span className="block text-[var(--muted)]">{j.date}</span>
          </button>
        ))}
      </div>

      {erreur ? <p className="text-sm text-[var(--danger)]">{erreur}</p> : null}
      {!erreur && creneaux === null ? (
        <p className="text-sm text-[var(--muted)]">Recherche des créneaux libres…</p>
      ) : null}
      {creneaux?.length === 0 ? (
        <p className="text-sm text-[var(--muted)]">Aucun créneau libre ce jour-là.</p>
      ) : null}

      {creneaux && creneaux.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {creneaux.map((h) => {
            const choisi = valeur?.jour === jour && valeur?.heure === h;
            return (
              <button
                key={h}
                type="button"
                onClick={() => onChange(choisi ? null : { jour, heure: h })}
                className={`rounded-md border px-3 py-2 text-sm tabular-nums ${
                  choisi
                    ? "border-[var(--accent)] bg-[var(--accent)] text-white"
                    : "border-[var(--border)] bg-[var(--surface-2)]"
                }`}
              >
                {h}
              </button>
            );
          })}
        </div>
      ) : null}

      {valeur ? (
        <p className="mt-3 text-sm">
          Retenu :{" "}
          <strong>
            {formatParis(dateParis(valeur.jour, valeur.heure), { dateStyle: "full", timeStyle: "short" })}
          </strong>{" "}
          <button
            type="button"
            onClick={() => onChange(null)}
            className="ml-1 underline text-[var(--muted)]"
          >
            retirer
          </button>
        </p>
      ) : null}
    </fieldset>
  );
}
