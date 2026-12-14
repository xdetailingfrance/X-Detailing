"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LIBELLE_STATUT_ENTREPRISE, type StatutEntreprise } from "@/lib/pro";

/**
 * Ouvrir, suspendre ou remettre en attente un espace.
 *
 * L'activation prévient la société par e-mail : sans message, elle
 * attendrait sans savoir que son accès est ouvert. Une suspension, elle,
 * laisse les factures visibles et ferme seulement la réservation.
 */
export default function StatutEspace({ id, statut }: { id: string; statut: StatutEntreprise }) {
  const router = useRouter();
  const [occupe, setOccupe] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function changer(nouveau: StatutEntreprise) {
    if (occupe) return;
    if (nouveau === "SUSPENDUE" && !window.confirm("Suspendre cet espace ? La société ne pourra plus réserver.")) return;
    setOccupe(true);
    setMessage(null);
    const reponse = await fetch(`/api/entreprises/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ statut: nouveau }),
    });
    setOccupe(false);
    if (!reponse.ok) {
      const donnees = await reponse.json().catch(() => null);
      setMessage(donnees?.error ?? "Changement impossible.");
      return;
    }
    router.refresh();
  }

  const autres = (["EN_ATTENTE", "ACTIVE", "SUSPENDUE"] as StatutEntreprise[]).filter((s) => s !== statut);

  return (
    <div className="flex flex-col gap-2 border-t border-[var(--border)] pt-3">
      <div className="flex flex-wrap gap-2">
        {autres.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => changer(s)}
            disabled={occupe}
            className={`bo-bouton ${s === "ACTIVE" ? "border-[var(--success)]/40 text-[var(--success)]" : ""} ${
              s === "SUSPENDUE" ? "border-[var(--danger)]/40 text-[var(--danger)]" : ""
            }`}
          >
            {s === "ACTIVE" ? "Activer l'espace" : s === "SUSPENDUE" ? "Suspendre" : "Remettre en attente"}
          </button>
        ))}
      </div>
      <p className="text-xs text-[var(--muted)]">
        Actuellement : {LIBELLE_STATUT_ENTREPRISE[statut].toLowerCase()}.
      </p>
      {message && <p className="text-sm text-[var(--danger)]">{message}</p>}
    </div>
  );
}
