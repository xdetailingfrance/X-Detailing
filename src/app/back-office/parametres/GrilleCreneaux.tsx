"use client";

/*
 * Les heures de départ que le site propose, jour par jour.
 *
 * Elles étaient écrites dans le code : changer d'horaires demandait un
 * déploiement. Elles se règlent ici, et ce qui est enregistré est aussitôt
 * ce que voit un client sur la page de réservation.
 *
 * Un jour sans aucune heure est un jour fermé : c'est dit à l'écran, parce
 * qu'une liste vide pourrait tout aussi bien passer pour un oubli.
 */
import { useState } from "react";
import { useRouter } from "next/navigation";

const JOURS = [
  { numero: 1, nom: "Lundi" },
  { numero: 2, nom: "Mardi" },
  { numero: 3, nom: "Mercredi" },
  { numero: 4, nom: "Jeudi" },
  { numero: 5, nom: "Vendredi" },
  { numero: 6, nom: "Samedi" },
  { numero: 0, nom: "Dimanche" },
];

function formater(heure: string) {
  const [h, m] = heure.split(":");
  return m === "00" ? `${Number(h)}h` : `${Number(h)}h${m}`;
}

function enMinutes(heure: string) {
  const [h, m] = heure.split(":").map(Number);
  return h * 60 + m;
}

export default function GrilleCreneaux({
  grilleInitiale,
  finJournee,
  dureeMinimale,
}: {
  grilleInitiale: Record<number, string[]>;
  /** La plus tardive des fins de journée des laveurs actifs. */
  finJournee: string;
  /** La plus courte des prestations proposées, en minutes. */
  dureeMinimale: number;
}) {
  const router = useRouter();
  const [grille, setGrille] = useState(grilleInitiale);
  const [saisie, setSaisie] = useState<Record<number, string>>({});
  const [enCours, setEnCours] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  /*
   * Une heure peut être dans la grille sans jamais être vendable : si même
   * la prestation la plus courte dépasse la fin de journée des laveurs, le
   * site ne proposera jamais ce départ. Mieux vaut le dire ici que laisser
   * quelqu'un croire à une panne.
   */
  const intenable = (heure: string) => enMinutes(heure) + dureeMinimale > enMinutes(finJournee);

  async function envoyer(corps: Record<string, unknown>) {
    setEnCours(true);
    setErreur(null);
    setMessage(null);
    const res = await fetch("/api/reglages/creneaux", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(corps),
    });
    const data = await res.json().catch(() => ({}));
    setEnCours(false);
    if (!res.ok) {
      setErreur(data.error ?? "L'enregistrement a échoué.");
      return false;
    }
    setGrille(data.grille);
    setMessage(
      data.plagesProEffacees > 0
        ? `Enregistré. ${data.plagesProEffacees} plage réservée aux pros portait une heure qui n'existe plus : elle a été retirée.`
        : "Enregistré. Le site propose ces heures dès maintenant."
    );
    router.refresh();
    return true;
  }

  async function ajouter(jourSemaine: number) {
    const heure = (saisie[jourSemaine] ?? "").trim();
    if (!heure) return;
    const heures = [...new Set([...(grille[jourSemaine] ?? []), heure])].sort();
    if (await envoyer({ jourSemaine, heures })) {
      setSaisie((s) => ({ ...s, [jourSemaine]: "" }));
    }
  }

  function retirer(jourSemaine: number, heure: string) {
    return envoyer({ jourSemaine, heures: (grille[jourSemaine] ?? []).filter((h) => h !== heure) });
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-[var(--muted)]">
        Les heures auxquelles une prestation peut commencer. Un jour sans aucune heure est fermé :
        le site n&apos;y propose rien.
      </p>

      <div className="flex flex-col gap-2">
        {JOURS.map(({ numero, nom }) => {
          const heures = grille[numero] ?? [];
          return (
            <div
              key={numero}
              className="flex flex-wrap items-center gap-2 rounded-md bg-[var(--surface-2)] px-3 py-2 text-sm"
            >
              <span className="w-24 shrink-0 text-[var(--muted)]">{nom}</span>
              {heures.length === 0 ? (
                <span className="text-[var(--muted)] italic">fermé</span>
              ) : (
                heures.map((h) => (
                  <span
                    key={h}
                    title={
                      intenable(h)
                        ? `Aucun laveur ne peut terminer avant ${formater(finJournee)} : ce départ ne sera jamais proposé.`
                        : undefined
                    }
                    className={`inline-flex items-center gap-1 rounded-md bg-[var(--surface)] border px-2 py-1 ${
                      intenable(h) ? "border-[var(--warning)]" : "border-[var(--border)]"
                    }`}
                  >
                    {formater(h)}
                    {intenable(h) && <span className="text-[var(--warning)]">!</span>}
                    <button
                      type="button"
                      onClick={() => retirer(numero, h)}
                      disabled={enCours}
                      aria-label={`Retirer le départ de ${formater(h)} le ${nom.toLowerCase()}`}
                      className="text-[var(--muted)] hover:text-[var(--danger)] transition disabled:opacity-50"
                    >
                      ×
                    </button>
                  </span>
                ))
              )}
              <span className="ml-auto flex items-center gap-2">
                <input
                  type="time"
                  value={saisie[numero] ?? ""}
                  onChange={(e) => setSaisie((s) => ({ ...s, [numero]: e.target.value }))}
                  aria-label={`Nouvelle heure de départ le ${nom.toLowerCase()}`}
                  className="rounded-md bg-[var(--surface)] border border-[var(--border)] px-2 py-1"
                />
                <button
                  type="button"
                  onClick={() => ajouter(numero)}
                  disabled={enCours || !saisie[numero]}
                  className="rounded-md bg-[var(--surface)] border border-[var(--border)] px-3 py-1 hover:border-[var(--accent)] transition disabled:opacity-40"
                >
                  Ajouter
                </button>
                {heures.length > 0 && (
                  <button
                    type="button"
                    onClick={() => envoyer({ touteLaSemaine: true, heures })}
                    disabled={enCours}
                    className="text-xs text-[var(--muted)] hover:text-[var(--accent)] transition disabled:opacity-50"
                  >
                    Appliquer à toute la semaine
                  </button>
                )}
              </span>
            </div>
          );
        })}
      </div>

      {erreur && <p className="text-sm text-[var(--danger)]">{erreur}</p>}
      {message && <p className="text-sm text-[var(--success)]">{message}</p>}
      {Object.values(grille).flat().some(intenable) && (
        <p className="text-sm text-[var(--warning)]">
          Les heures marquées d&apos;un « ! » ne seront jamais proposées : même la prestation la
          plus courte ({dureeMinimale} min) dépasse {formater(finJournee)}, la fin de journée du
          laveur qui finit le plus tard. Allongez sa journée dans Opérateurs, ou avancez le départ.
        </p>
      )}
      <p className="text-xs text-[var(--muted)]">
        Les rendez-vous déjà pris ne bougent pas : ils gardent leur heure, même si elle disparaît
        de la grille.
      </p>
    </div>
  );
}
