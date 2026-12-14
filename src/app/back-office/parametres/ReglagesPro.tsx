"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

/**
 * Les deux réglages qui conditionnent les disponibilités professionnelles.
 *
 * Le temps de route s'applique aux contrats à venir, jamais aux contrats
 * en cours : déplacer les créneaux d'un client déjà engagé depuis un
 * réglage global reviendrait à annuler des rendez-vous sans le dire.
 */
type Plage = { id: string; jourSemaine: number; heure: string };

const JOURS = ["Dimanche", "Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi"];

export default function ReglagesPro({
  tamponInitial,
  plagesInitiales,
  heuresPossibles,
}: {
  tamponInitial: number;
  plagesInitiales: Plage[];
  heuresPossibles: string[];
}) {
  const router = useRouter();
  const [tampon, setTampon] = useState(String(tamponInitial));
  const [jour, setJour] = useState("1");
  const [heure, setHeure] = useState(heuresPossibles[0] ?? "08:30");
  const [message, setMessage] = useState<string | null>(null);
  const [occupe, setOccupe] = useState(false);

  async function enregistrerTampon() {
    setOccupe(true);
    setMessage(null);
    const reponse = await fetch("/api/reglages", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tamponTrajetMinutes: Number(tampon) }),
    });
    const donnees = await reponse.json().catch(() => null);
    setOccupe(false);
    setMessage(reponse.ok ? "Enregistré." : (donnees?.error ?? "Enregistrement impossible."));
    if (reponse.ok) router.refresh();
  }

  async function ajouterPlage() {
    setOccupe(true);
    setMessage(null);
    const reponse = await fetch("/api/reglages/plages-pro", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jourSemaine: Number(jour), heure }),
    });
    const donnees = await reponse.json().catch(() => null);
    setOccupe(false);
    if (!reponse.ok) {
      setMessage(donnees?.error ?? "Ajout impossible.");
      return;
    }
    router.refresh();
  }

  async function retirerPlage(id: string) {
    setOccupe(true);
    await fetch(`/api/reglages/plages-pro?id=${id}`, { method: "DELETE" });
    setOccupe(false);
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-sm">
          Temps de route entre deux adresses (minutes)
          <input
            type="number"
            min={0}
            max={240}
            className="bo-champ w-40 tabular-nums"
            value={tampon}
            onChange={(e) => setTampon(e.target.value)}
          />
        </label>
        <button type="button" onClick={enregistrerTampon} disabled={occupe} className="bo-bouton">
          Enregistrer
        </button>
      </div>
      <p className="text-xs text-[var(--muted)]">
        Proposé aux nouveaux contrats. Les contrats en cours gardent le leur : un réglage global ne doit pas déplacer
        des disponibilités déjà annoncées à un client.
      </p>

      <div className="flex flex-col gap-3 border-t border-[var(--border)] pt-4">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--muted)]">
          Créneaux réservés aux professionnels
        </p>
        {plagesInitiales.length === 0 ? (
          <p className="text-sm text-[var(--muted)]">
            Aucun pour l&apos;instant : tous les créneaux sont ouverts aux particuliers comme aux sociétés.
          </p>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {plagesInitiales.map((plage) => (
              <li
                key={plage.id}
                className="flex items-center gap-2 rounded-full border border-[var(--accent)]/40 px-3 py-1 text-sm"
              >
                {JOURS[plage.jourSemaine]} · {plage.heure}
                <button
                  type="button"
                  onClick={() => retirerPlage(plage.id)}
                  disabled={occupe}
                  className="text-[var(--muted)] transition-colors hover:text-[var(--danger)]"
                  aria-label="Retirer ce créneau"
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-sm">
            Jour
            <select className="bo-champ" value={jour} onChange={(e) => setJour(e.target.value)}>
              {JOURS.map((libelle, index) => (
                <option key={libelle} value={index}>
                  {libelle}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm">
            Heure
            <select className="bo-champ" value={heure} onChange={(e) => setHeure(e.target.value)}>
              {heuresPossibles.map((h) => (
                <option key={h} value={h}>
                  {h}
                </option>
              ))}
            </select>
          </label>
          <button type="button" onClick={ajouterPlage} disabled={occupe} className="bo-bouton">
            Réserver ce créneau
          </button>
        </div>
      </div>

      {message && <p className="text-sm text-[var(--muted)]">{message}</p>}
    </div>
  );
}
