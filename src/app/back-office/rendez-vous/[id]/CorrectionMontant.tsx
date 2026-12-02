"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

/**
 * Corrige le montant d'un rendez-vous, y compris après la clôture.
 *
 * Le cas qui l'a imposée : une prestation encaissée 120 € au terminal alors
 * que la facture envoyée disait 99 €. L'écart restait dans la comptabilité
 * sans pièce pour le justifier.
 *
 * Quand une facture a déjà été émise, elle est reconstruite et renvoyée
 * automatiquement — compter sur quelqu'un pour y penser, c'est le garantir
 * oublié.
 */
export default function CorrectionMontant({
  rendezVousId,
  prixTotal,
  supplementMontant,
  supplementMotif,
  factureEmise,
}: {
  rendezVousId: string;
  prixTotal: number;
  supplementMontant: number;
  supplementMotif: string | null;
  factureEmise: boolean;
}) {
  const router = useRouter();
  const [ouvert, setOuvert] = useState(false);
  const [montant, setMontant] = useState(String(supplementMontant || ""));
  const [motif, setMotif] = useState(supplementMotif ?? "");
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function enregistrer() {
    setEnCours(true);
    setErreur(null);
    setMessage(null);
    const res = await fetch(`/api/rendez-vous/${rendezVousId}/supplement`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ montant: Number(montant.replace(",", ".")) || 0, motif }),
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
          ? `Total porté à ${data.prixTotal} €. Facture corrigée renvoyée au client.`
          : `Total porté à ${data.prixTotal} €, mais la facture n'est PAS partie : ${data.factureRenvoyee.erreur}`
        : `Total porté à ${data.prixTotal} €.`
    );
    setOuvert(false);
    router.refresh();
  }

  return (
    <section className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4">
      <h2 className="font-medium">Montant</h2>
      <p className="mt-1 text-sm text-[var(--muted)]">
        Total actuel : <strong className="text-[var(--fg)]">{prixTotal} €</strong>
        {supplementMontant !== 0 && (
          <>
            {" "}
            · dont {supplementMontant} € de supplément{supplementMotif ? ` (${supplementMotif})` : ""}
          </>
        )}
      </p>

      {message && <p className="mt-3 text-sm text-[var(--success)]">{message}</p>}
      {erreur && <p className="mt-3 text-sm text-[var(--danger)]">{erreur}</p>}

      {ouvert ? (
        <div className="mt-3 flex flex-col gap-2">
          <label className="flex flex-col gap-1 text-sm">
            Supplément (€) — 0 pour le retirer
            <input
              type="number"
              inputMode="decimal"
              step="0.01"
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
              placeholder="Temps supplémentaire"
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
              onClick={enregistrer}
              disabled={enCours || (Number(montant.replace(",", ".")) !== 0 && motif.trim().length < 3)}
              className="rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-medium transition hover:bg-[var(--accent-2)] disabled:opacity-50"
            >
              {enCours ? "…" : "Enregistrer"}
            </button>
            <button
              onClick={() => setOuvert(false)}
              disabled={enCours}
              className="rounded-md border border-[var(--border)] px-4 py-2 text-sm disabled:opacity-50"
            >
              Annuler
            </button>
          </div>
        </div>
      ) : (
        <button
          onClick={() => setOuvert(true)}
          className="mt-3 rounded-md border border-[var(--border)] px-4 py-2 text-sm transition hover:bg-[var(--surface-2)]"
        >
          Corriger le montant
        </button>
      )}
    </section>
  );
}
