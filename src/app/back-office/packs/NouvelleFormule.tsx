"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

/**
 * Créer une formule. Elle naît sans prix : la grille par gabarit se
 * renseigne juste après, et une formule sans tarif ne s'affiche pas sur le
 * site (src/lib/prestationsPubliques.ts) — on ne met donc jamais en vente
 * une prestation dont le prix est vide.
 */
export default function NouvelleFormule() {
  const router = useRouter();
  const [ouvert, setOuvert] = useState(false);
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  async function envoyer(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErreur(null);
    setEnCours(true);
    const donnees = new FormData(event.currentTarget);
    const res = await fetch("/api/packs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        nom: donnees.get("nom"),
        description: donnees.get("description") || null,
        dureeMinMinutes: Number(donnees.get("dureeMinMinutes")),
        dureeMaxMinutes: Number(donnees.get("dureeMaxMinutes") || donnees.get("dureeMinMinutes")),
      }),
    });
    setEnCours(false);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setErreur(data.error ?? "Création impossible.");
      return;
    }
    setOuvert(false);
    router.refresh();
  }

  if (!ouvert) {
    return (
      <button
        type="button"
        onClick={() => setOuvert(true)}
        className="w-fit rounded-xl border border-dashed border-[var(--border)] px-4 py-2 text-sm text-[var(--muted)] transition hover:border-[var(--accent)]/60 hover:text-[var(--accent-clair)]"
      >
        + Nouvelle formule
      </button>
    );
  }

  const champ = "rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm";
  return (
    <form onSubmit={envoyer} className="bo-panneau flex flex-col gap-3 rounded-2xl p-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="flex flex-col gap-1 text-sm lg:col-span-2">
          <span className="text-[var(--muted)]">Nom</span>
          <input name="nom" required className={champ} placeholder="Lavage express" />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-[var(--muted)]">Durée mini (minutes)</span>
          <input name="dureeMinMinutes" inputMode="numeric" required className={champ} placeholder="90" />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-[var(--muted)]">Durée maxi (minutes)</span>
          <input name="dureeMaxMinutes" inputMode="numeric" className={champ} placeholder="90" />
        </label>
      </div>
      <label className="flex flex-col gap-1 text-sm">
        <span className="text-[var(--muted)]">Description</span>
        <textarea name="description" rows={2} className={`${champ} resize-y`} />
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={enCours}
          className="rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-medium transition hover:bg-[var(--accent-2)] disabled:opacity-50"
        >
          {enCours ? "Création…" : "Créer la formule"}
        </button>
        <button
          type="button"
          onClick={() => setOuvert(false)}
          className="text-xs text-[var(--muted)] hover:text-[var(--encre)]"
        >
          Annuler
        </button>
        {erreur && <p className="text-sm text-[var(--danger)]">{erreur}</p>}
      </div>
      <p className="text-xs text-[var(--muted)]">
        La formule n&apos;apparaîtra sur le site qu&apos;une fois au moins un tarif renseigné.
      </p>
    </form>
  );
}
