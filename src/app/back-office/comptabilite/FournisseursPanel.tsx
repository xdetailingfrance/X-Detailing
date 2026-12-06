"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

/**
 * Factures fournisseurs du mois : dépôt et retrait.
 *
 * Contrairement aux factures clients, elles n'existent nulle part dans le
 * système — produits, matériel, carburant, assurances arrivent par e-mail
 * ou en papier. Elles sont déposées ici pour entrer dans le dossier
 * mensuel.
 */
const CATEGORIES = [
  ["PRODUITS", "Produits"],
  ["MATERIEL", "Matériel"],
  ["CARBURANT", "Carburant"],
  ["ASSURANCE", "Assurance"],
  ["LOYER", "Loyer"],
  ["AUTRE", "Autre"],
] as const;

export default function FournisseursPanel({
  mois,
  factures,
}: {
  mois: string;
  factures: {
    id: string;
    fournisseur: string;
    reference: string | null;
    date: string;
    montantTtc: number;
    categorie: string;
    nomFichier: string;
  }[];
}) {
  const router = useRouter();
  const [ouvert, setOuvert] = useState(false);
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  async function deposer(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setEnCours(true);
    setErreur(null);
    const res = await fetch("/api/comptabilite/fournisseurs", {
      method: "POST",
      body: new FormData(event.currentTarget),
    });
    const data = await res.json().catch(() => ({}));
    setEnCours(false);
    if (!res.ok) {
      setErreur(data.error ?? "Dépôt impossible.");
      return;
    }
    setOuvert(false);
    router.refresh();
  }

  async function retirer(id: string) {
    setErreur(null);
    const res = await fetch(`/api/comptabilite/fournisseurs/${id}`, { method: "DELETE" });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setErreur(data.error ?? "Retrait impossible.");
      return;
    }
    router.refresh();
  }

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--muted)]">
          Factures fournisseurs
        </h2>
        <button onClick={() => setOuvert((o) => !o)} className="bo-bouton">
          {ouvert ? "Fermer" : "+ Déposer une facture"}
        </button>
      </div>

      {ouvert && (
        <form onSubmit={deposer} className="bo-panneau flex flex-col gap-3 rounded-2xl p-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-sm">
              Fournisseur
              <input name="fournisseur" required placeholder="Total Énergies" className="bo-champ" />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              Référence de la facture
              <input name="reference" placeholder="FA-2026-0912" className="bo-champ" />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              Date
              <input name="date" type="date" required defaultValue={`${mois}-01`} className="bo-champ" />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              Montant TTC (€)
              <input name="montantTtc" type="number" step="0.01" min="0" required className="bo-champ" />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              Catégorie
              <select name="categorie" className="bo-champ" defaultValue="PRODUITS">
                {CATEGORIES.map(([valeur, libelle]) => (
                  <option key={valeur} value={valeur}>
                    {libelle}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-sm">
              Fichier — PDF ou photo
              <input name="fichier" type="file" accept="application/pdf,image/*" required className="bo-champ" />
            </label>
          </div>
          <button
            type="submit"
            disabled={enCours}
            className="self-start rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white transition hover:bg-[var(--accent-2)] disabled:opacity-50"
          >
            {enCours ? "Dépôt…" : "Déposer"}
          </button>
        </form>
      )}

      {erreur && <p className="text-sm text-[var(--danger)]">{erreur}</p>}

      <div className="bo-panneau overflow-x-auto rounded-2xl">
        <table className="w-full min-w-[620px] text-sm">
          <thead className="text-left text-[var(--muted)]">
            <tr>
              <th className="px-4 py-3 font-medium">Fournisseur</th>
              <th className="px-4 py-3 font-medium">Référence</th>
              <th className="px-4 py-3 font-medium">Date</th>
              <th className="px-4 py-3 font-medium">Catégorie</th>
              <th className="px-4 py-3 text-right font-medium">TTC</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {factures.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center text-[var(--muted)]">
                  Aucune facture fournisseur sur ce mois.
                </td>
              </tr>
            )}
            {factures.map((f) => (
              <tr key={f.id} className="border-t border-[var(--border)]">
                <td className="px-4 py-2">{f.fournisseur}</td>
                <td className="px-4 py-2 tabular-nums text-[var(--muted)]">{f.reference ?? "—"}</td>
                <td className="px-4 py-2 tabular-nums text-[var(--muted)]">{f.date}</td>
                <td className="px-4 py-2 text-[var(--muted)]">{f.categorie}</td>
                <td className="px-4 py-2 text-right tabular-nums">{f.montantTtc.toFixed(2)} €</td>
                <td className="px-4 py-2 text-right">
                  <button
                    onClick={() => retirer(f.id)}
                    className="text-xs text-[var(--muted)] underline hover:text-[var(--danger)]"
                  >
                    retirer
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
