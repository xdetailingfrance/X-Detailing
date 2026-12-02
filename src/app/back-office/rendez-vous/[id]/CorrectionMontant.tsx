"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { Ajustement } from "@/lib/types";

/**
 * Corrige le montant d'un rendez-vous, y compris après la clôture.
 *
 * Deux cas sur la même prestation : elle a duré plus longtemps et le client
 * accepte 21 € de plus ; les cuirs annoncés n'ont pas été traités et on lui
 * retire 25 €. Deux raisons, deux lignes — un net de −4 € ne se défendrait
 * ni devant le client ni devant le comptable.
 *
 * Quand une facture a déjà été émise, elle est reconstruite et renvoyée
 * automatiquement : compter sur quelqu'un pour y penser, c'est le garantir
 * oublié.
 */
export default function CorrectionMontant({
  rendezVousId,
  prixTotal,
  ajustements,
  factureEmise,
}: {
  rendezVousId: string;
  prixTotal: number;
  ajustements: Ajustement[];
  factureEmise: boolean;
}) {
  const router = useRouter();
  const [sens, setSens] = useState<"plus" | "moins" | null>(null);
  const [montant, setMontant] = useState("");
  const [motif, setMotif] = useState("");
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function appeler(corps: Record<string, unknown>) {
    setEnCours(true);
    setErreur(null);
    setMessage(null);
    const res = await fetch(`/api/rendez-vous/${rendezVousId}/supplement`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(corps),
    });
    const data = await res.json().catch(() => ({}));
    setEnCours(false);
    if (!res.ok) {
      setErreur(data.error ?? "Correction impossible.");
      return;
    }
    // L'issue du renvoi est dite explicitement : une facture corrigée qu'on
    // croit partie alors qu'elle a échoué est pire que pas de correction.
    setMessage(
      data.factureRenvoyee
        ? data.factureRenvoyee.envoye
          ? `Total : ${data.prixTotal} €. Facture corrigée renvoyée au client.`
          : `Total : ${data.prixTotal} €, mais la facture n'est PAS partie : ${data.factureRenvoyee.erreur}`
        : `Total : ${data.prixTotal} €.`
    );
    setSens(null);
    setMontant("");
    setMotif("");
    router.refresh();
  }

  const valeur = Number(montant.replace(",", ".")) || 0;

  return (
    <section className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4">
      <h2 className="font-medium">Montant</h2>
      <p className="mt-1 text-sm text-[var(--muted)]">
        Total actuel : <strong className="text-[var(--fg)]">{prixTotal} €</strong>
      </p>

      {ajustements.length > 0 && (
        <ul className="mt-3 flex flex-col gap-1 text-sm">
          {ajustements.map((a, i) => (
            <li key={`${a.motif}-${i}`} className="flex items-center justify-between gap-3">
              <span>
                <span
                  className={`tabular-nums font-medium ${
                    a.montant > 0 ? "text-[var(--warning)]" : "text-[var(--success)]"
                  }`}
                >
                  {a.montant > 0 ? "+" : "−"} {Math.abs(a.montant)} €
                </span>{" "}
                <span className="text-[var(--muted)]">{a.motif}</span>
              </span>
              <button
                onClick={() => appeler({ retirer: i })}
                disabled={enCours}
                className="text-xs text-[var(--muted)] underline disabled:opacity-50"
              >
                retirer
              </button>
            </li>
          ))}
        </ul>
      )}

      {message && <p className="mt-3 text-sm text-[var(--success)]">{message}</p>}
      {erreur && <p className="mt-3 text-sm text-[var(--danger)]">{erreur}</p>}

      {sens ? (
        <div className="mt-3 flex flex-col gap-2">
          <label className="flex flex-col gap-1 text-sm">
            {sens === "plus" ? "Montant à ajouter (€)" : "Montant à retirer (€)"}
            <input
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0"
              value={montant}
              onChange={(e) => setMontant(e.target.value)}
              className="rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            Raison — elle apparaît en ligne sur la facture
            <input
              value={motif}
              onChange={(e) => setMotif(e.target.value)}
              placeholder={sens === "plus" ? "Temps supplémentaire" : "Cuirs non traités"}
              className="rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm"
            />
          </label>
          {factureEmise && (
            <p className="text-xs text-[var(--warning)]">
              Une facture a déjà été envoyée : elle sera corrigée et renvoyée au client.
            </p>
          )}
          <div className="flex gap-2">
            <button
              onClick={() => appeler({ montant: sens === "plus" ? valeur : -valeur, motif })}
              disabled={enCours || valeur <= 0 || motif.trim().length < 3}
              className="rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-medium transition hover:bg-[var(--accent-2)] disabled:opacity-50"
            >
              {enCours ? "…" : "Enregistrer"}
            </button>
            <button
              onClick={() => setSens(null)}
              disabled={enCours}
              className="rounded-md border border-[var(--border)] px-4 py-2 text-sm disabled:opacity-50"
            >
              Annuler
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-3 flex gap-2">
          <button
            onClick={() => setSens("plus")}
            className="rounded-md border border-[var(--border)] px-4 py-2 text-sm transition hover:bg-[var(--surface-2)]"
          >
            + Ajouter
          </button>
          <button
            onClick={() => setSens("moins")}
            className="rounded-md border border-[var(--border)] px-4 py-2 text-sm transition hover:bg-[var(--surface-2)]"
          >
            − Retirer
          </button>
        </div>
      )}
    </section>
  );
}
