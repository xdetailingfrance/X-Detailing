"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

/**
 * Avoirs sur la facture du rendez-vous.
 *
 * Une facture partie chez le client ne se supprime ni ne se réécrit : si
 * une partie n'est plus due, le droit impose un avoir — document distinct,
 * numéroté dans sa propre séquence, qui référence la facture qu'il annule.
 *
 * L'annulation complète du rendez-vous en émet un d'office. Ce panneau sert
 * aux annulations partielles : un geste commercial après coup, une
 * prestation facturée mais non rendue.
 */
export default function Avoirs({
  rendezVousId,
  numeroFacture,
  prixTotal,
  avoirs,
}: {
  rendezVousId: string;
  numeroFacture: string;
  prixTotal: number;
  avoirs: { numero: string; montant: number; motif: string; createdAt: string }[];
}) {
  const router = useRouter();
  const [ouvert, setOuvert] = useState(false);
  const [montant, setMontant] = useState("");
  const [motif, setMotif] = useState("");
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const deja = Math.round(avoirs.reduce((t, a) => t + a.montant, 0) * 100) / 100;
  const restant = Math.round((prixTotal - deja) * 100) / 100;

  async function emettre() {
    setEnCours(true);
    setErreur(null);
    setMessage(null);
    const res = await fetch(`/api/rendez-vous/${rendezVousId}/avoir`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ montant: Number(montant.replace(",", ".")), motif }),
    });
    const data = await res.json().catch(() => ({}));
    setEnCours(false);
    if (!res.ok) {
      setErreur(data.error ?? "Émission impossible.");
      return;
    }
    setMessage(`Avoir ${data.numero} de ${data.montant} € émis.`);
    setOuvert(false);
    setMontant("");
    setMotif("");
    router.refresh();
  }

  const valeur = Number(montant.replace(",", ".")) || 0;

  return (
    <section id="avoirs" className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4">
      <h2 className="font-medium">Avoirs</h2>
      <p className="mt-1 text-sm text-[var(--muted)]">
        Sur la facture <strong className="text-[var(--fg)]">{numeroFacture}</strong> · {prixTotal} €
        {deja > 0 && ` · ${deja} € déjà annulés`}
      </p>

      {avoirs.length > 0 && (
        <ul className="mt-3 flex flex-col gap-1 text-sm">
          {avoirs.map((a) => (
            <li key={a.numero} className="flex flex-wrap items-baseline justify-between gap-2">
              <span>
                <span className="font-medium tabular-nums text-[var(--accent-clair)]">{a.numero}</span>{" "}
                <span className="text-[var(--muted)]">{a.motif}</span>
              </span>
              <span className="tabular-nums text-[var(--danger)]">− {a.montant} €</span>
            </li>
          ))}
        </ul>
      )}

      {message && <p className="mt-3 text-sm text-[var(--success)]">{message}</p>}
      {erreur && <p className="mt-3 text-sm text-[var(--danger)]">{erreur}</p>}

      {restant <= 0 ? (
        <p className="mt-3 text-sm text-[var(--muted)]">Cette facture est entièrement annulée.</p>
      ) : ouvert ? (
        <div className="mt-3 flex flex-col gap-2">
          <label className="flex flex-col gap-1 text-sm">
            Montant à annuler (€) — au plus {restant} €
            <input
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0"
              max={restant}
              value={montant}
              onChange={(e) => setMontant(e.target.value)}
              className="rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            Motif — il figure sur l&apos;avoir
            <input
              value={motif}
              onChange={(e) => setMotif(e.target.value)}
              placeholder="Prestation non réalisée"
              className="rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm"
            />
          </label>
          <div className="flex gap-2">
            <button
              onClick={emettre}
              disabled={enCours || valeur <= 0 || valeur > restant || motif.trim().length < 3}
              className="rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-medium transition hover:bg-[var(--accent-2)] disabled:opacity-50"
            >
              {enCours ? "…" : "Émettre l'avoir"}
            </button>
            <button
              onClick={() => setOuvert(false)}
              disabled={enCours}
              className="rounded-md border border-[var(--border)] px-4 py-2 text-sm disabled:opacity-50"
            >
              Annuler
            </button>
          </div>
          <p className="text-xs text-[var(--muted)]">
            Un avoir ne se supprime pas : il porte son propre numéro de séquence.
          </p>
        </div>
      ) : (
        <button
          onClick={() => setOuvert(true)}
          className="mt-3 rounded-md border border-[var(--border)] px-4 py-2 text-sm transition hover:bg-[var(--surface-2)]"
        >
          Établir un avoir
        </button>
      )}
    </section>
  );
}
