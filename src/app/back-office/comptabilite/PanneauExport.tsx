"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

/**
 * Choix du mois et téléchargement du dossier.
 *
 * Trois périmètres : clients seuls, fournisseurs seuls, ou le dossier
 * complet. Le comptable demande parfois l'un sans l'autre, et refaire le
 * tri à la main dans un PDF de cent pages n'est pas une option.
 */
export default function PanneauExport({
  mois,
  choisi,
  libelle,
}: {
  mois: string[];
  choisi: string;
  libelle: string;
}) {
  const router = useRouter();
  const [enCours, setEnCours] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  async function telecharger(perimetre: "CLIENTS" | "FOURNISSEURS" | "TOUT") {
    setEnCours(perimetre);
    setErreur(null);
    setMessage(null);
    try {
      const res = await fetch(
        `/api/comptabilite/export?mois=${encodeURIComponent(choisi)}&perimetre=${perimetre}`
      );
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setErreur(data.error ?? "Export impossible.");
        return;
      }
      // Le PDF est reçu puis déclenché : un lien direct ne permettrait pas
      // de rendre l'erreur lisible ni de compter l'export.
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const lien = document.createElement("a");
      lien.href = url;
      lien.download = `Comptabilite-${choisi}-${perimetre.toLowerCase()}.pdf`;
      lien.click();
      URL.revokeObjectURL(url);

      const manquantes = Number(res.headers.get("X-Pieces-Manquantes") ?? "0");
      setMessage(
        manquantes > 0
          ? `Dossier téléchargé, mais ${manquantes} pièce${manquantes > 1 ? "s sont introuvables" : " est introuvable"} dans le stockage — elles manquent au PDF.`
          : "Dossier téléchargé."
      );
      router.refresh();
    } catch {
      setErreur("Export impossible.");
    } finally {
      setEnCours(null);
    }
  }

  return (
    <section className="bo-panneau flex flex-col gap-4 rounded-2xl p-4 md:p-5">
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-[var(--muted)]">Mois</span>
          <select
            value={choisi}
            onChange={(e) => router.push(`/back-office/comptabilite?mois=${e.target.value}`)}
            className="bo-champ min-w-[12rem]"
          >
            {mois.map((m) => (
              <option key={m} value={m}>
                {new Date(`${m}-01T12:00:00Z`).toLocaleDateString("fr-FR", {
                  month: "long",
                  year: "numeric",
                })}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          onClick={() => telecharger("TOUT")}
          disabled={enCours !== null}
          className="rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white transition hover:bg-[var(--accent-2)] disabled:opacity-50"
        >
          {enCours === "TOUT" ? "Assemblage…" : `Dossier complet — ${libelle}`}
        </button>
        <button
          onClick={() => telecharger("CLIENTS")}
          disabled={enCours !== null}
          className="bo-bouton disabled:opacity-50"
        >
          {enCours === "CLIENTS" ? "…" : "Factures clients seules"}
        </button>
        <button
          onClick={() => telecharger("FOURNISSEURS")}
          disabled={enCours !== null}
          className="bo-bouton disabled:opacity-50"
        >
          {enCours === "FOURNISSEURS" ? "…" : "Factures fournisseurs seules"}
        </button>
      </div>

      {message && <p className="text-sm text-[var(--success)]">{message}</p>}
      {erreur && <p className="text-sm text-[var(--danger)]">{erreur}</p>}
      <p className="text-xs text-[var(--muted)]">
        Le PDF s&apos;ouvre sur un récapitulatif chiffré, puis chaque pièce dans l&apos;ordre
        chronologique, avec son numéro d&apos;origine.
      </p>
    </section>
  );
}
