"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

/**
 * Commission de licence d'un opérateur.
 *
 * Le taux était écrit en dur à 18 % et appliqué à tout le monde, y compris
 * aux prestations réalisées par le gérant lui-même — une licence ne se
 * prélève pas sur son propre travail.
 *
 * « Sous licence » décoché met la commission à zéro pour cet opérateur,
 * sans toucher à son taux, qui reste là s'il repasse sous licence.
 */
export default function CommissionForm({
  operateurId,
  sousLicence: sousLicenceInitial,
  tauxCommission: tauxInitial,
  tauxDefaut,
}: {
  operateurId: string;
  sousLicence: boolean;
  /** Fraction (0.18), affichée en pourcentage. */
  tauxCommission: number;
  tauxDefaut: number;
}) {
  const router = useRouter();
  const [sousLicence, setSousLicence] = useState(sousLicenceInitial);
  const [taux, setTaux] = useState(String(Math.round(tauxInitial * 10000) / 100));
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function enregistrer(corps: Record<string, unknown>) {
    setEnCours(true);
    setErreur(null);
    setMessage(null);
    const res = await fetch(`/api/operateurs/${operateurId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(corps),
    });
    const data = await res.json().catch(() => ({}));
    setEnCours(false);
    if (!res.ok) {
      setErreur(data.error ?? "Modification impossible.");
      return;
    }
    setMessage("Enregistré.");
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-2 text-sm">
      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={sousLicence}
          disabled={enCours}
          onChange={(e) => {
            setSousLicence(e.target.checked);
            enregistrer({ sousLicence: e.target.checked });
          }}
        />
        Sous licence X Detailing
      </label>

      {sousLicence ? (
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2">
            Commission
            <input
              type="number"
              inputMode="decimal"
              step="0.5"
              min="0"
              max="100"
              value={taux}
              onChange={(e) => setTaux(e.target.value)}
              disabled={enCours}
              className="w-20 rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2 py-1 text-sm tabular-nums"
            />
            %
          </label>
          <button
            onClick={() => enregistrer({ tauxCommission: Number(taux.replace(",", ".")) })}
            disabled={enCours}
            className="rounded-md border border-[var(--border)] px-3 py-1 text-sm transition hover:bg-[var(--surface-2)] disabled:opacity-50"
          >
            {enCours ? "…" : "Appliquer"}
          </button>
          <span className="text-xs text-[var(--muted)]">
            défaut {Math.round(tauxDefaut * 100)} %
          </span>
        </div>
      ) : (
        <p className="text-xs text-[var(--muted)]">
          Exploitant : aucune commission n&apos;est prélevée sur ses prestations.
        </p>
      )}

      {message && <p className="text-xs text-[var(--success)]">{message}</p>}
      {erreur && <p className="text-xs text-[var(--danger)]">{erreur}</p>}
      <p className="text-xs text-[var(--muted)]">
        Les prestations déjà clôturées gardent le taux appliqué le jour même.
      </p>
    </div>
  );
}
