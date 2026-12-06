"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

/**
 * Réglage général de la commission de licence.
 *
 * L'interrupteur met tout le réseau à zéro d'un coup ; le taux par défaut
 * s'applique aux opérateurs qui n'en ont pas de propre.
 */
export default function ReglagesCommission({
  commissionActive: activeInitial,
  tauxCommissionDefaut,
}: {
  commissionActive: boolean;
  tauxCommissionDefaut: number;
}) {
  const router = useRouter();
  const [active, setActive] = useState(activeInitial);
  const [taux, setTaux] = useState(String(Math.round(tauxCommissionDefaut * 10000) / 100));
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function enregistrer(corps: Record<string, unknown>) {
    setEnCours(true);
    setErreur(null);
    setMessage(null);
    const res = await fetch("/api/reglages", {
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
    <section className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4">
      <h2 className="font-medium">Commission de licence</h2>
      <div className="mt-3 flex flex-col gap-3 text-sm">
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={active}
            disabled={enCours}
            onChange={(e) => {
              setActive(e.target.checked);
              enregistrer({ commissionActive: e.target.checked });
            }}
          />
          Prélever une commission sur les prestations des opérateurs sous licence
        </label>

        {active ? (
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2">
              Taux par défaut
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
              onClick={() => enregistrer({ tauxCommissionDefaut: Number(taux.replace(",", ".")) })}
              disabled={enCours}
              className="rounded-md border border-[var(--border)] px-3 py-1 text-sm transition hover:bg-[var(--surface-2)] disabled:opacity-50"
            >
              {enCours ? "…" : "Appliquer"}
            </button>
          </div>
        ) : (
          <p className="text-xs text-[var(--muted)]">
            Aucune commission n&apos;est prélevée, quel que soit le taux des opérateurs.
          </p>
        )}

        {message && <p className="text-xs text-[var(--success)]">{message}</p>}
        {erreur && <p className="text-xs text-[var(--danger)]">{erreur}</p>}
        <p className="text-xs text-[var(--muted)]">
          Un changement ne touche aucune prestation passée : chacune porte le taux appliqué le jour de sa
          clôture.
        </p>
      </div>
    </section>
  );
}
