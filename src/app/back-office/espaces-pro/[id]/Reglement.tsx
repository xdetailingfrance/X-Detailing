"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

/**
 * Marquer une facture payée, ou relancer.
 *
 * Le montant est pré-rempli avec le reste dû — c'est le cas courant — mais
 * reste modifiable : un versement partiel arrive, et le forcer au total
 * ferait mentir le suivi.
 */
const MOYENS = [
  ["VIREMENT", "Virement"],
  ["CHEQUE", "Chèque"],
  ["CARTE", "Carte"],
  ["ESPECES", "Espèces"],
  ["PRELEVEMENT", "Prélèvement"],
];

export default function Reglement({
  id,
  numero,
  reste,
  relancable,
}: {
  id: string;
  numero: string;
  reste: number;
  relancable: boolean;
}) {
  const router = useRouter();
  const [ouvert, setOuvert] = useState(false);
  const [montant, setMontant] = useState(String(Math.max(0, reste)));
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [moyen, setMoyen] = useState("VIREMENT");
  const [reference, setReference] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [occupe, setOccupe] = useState(false);

  async function enregistrer() {
    if (occupe) return;
    setOccupe(true);
    setMessage(null);
    const reponse = await fetch(`/api/rendez-vous/${id}/reglement`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ montant: Number(montant), date, moyen, reference: reference || null }),
    });
    const donnees = await reponse.json().catch(() => null);
    setOccupe(false);
    if (!reponse.ok) {
      setMessage(donnees?.error ?? "Enregistrement impossible.");
      return;
    }
    setOuvert(false);
    router.refresh();
  }

  async function relancer() {
    if (occupe) return;
    setOccupe(true);
    setMessage(null);
    const reponse = await fetch(`/api/rendez-vous/${id}/relance`, { method: "POST" });
    const donnees = await reponse.json().catch(() => null);
    setOccupe(false);
    setMessage(reponse.ok ? "Relance envoyée." : (donnees?.error ?? "Relance impossible."));
  }

  return (
    <div className="flex flex-col gap-3 border-t border-[var(--border)] pt-3">
      <div className="flex flex-wrap gap-2">
        {reste > 0 && (
          <button type="button" onClick={() => setOuvert((o) => !o)} className="bo-bouton">
            {ouvert ? "Annuler" : "Marquer payée"}
          </button>
        )}
        {relancable && (
          <button type="button" onClick={relancer} disabled={occupe} className="bo-bouton">
            Relancer
          </button>
        )}
        {/* L'avoir se fait sur le dossier : c'est là que vit l'historique des
            avoirs déjà émis, et une facture ne se corrige jamais en place. */}
        <Link href={`/back-office/rendez-vous/${id}#avoirs`} className="bo-bouton">
          Faire un avoir
        </Link>
      </div>

      {ouvert && (
        <div className="grid gap-3 sm:grid-cols-4 sm:items-end">
          <label className="flex flex-col gap-1 text-xs">
            Montant reçu
            <input
              type="number"
              step="0.01"
              className="bo-champ tabular-nums"
              value={montant}
              onChange={(e) => setMontant(e.target.value)}
            />
          </label>
          <label className="flex flex-col gap-1 text-xs">
            Date
            <input type="date" className="bo-champ" value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          <label className="flex flex-col gap-1 text-xs">
            Moyen
            <select className="bo-champ" value={moyen} onChange={(e) => setMoyen(e.target.value)}>
              {MOYENS.map(([valeur, libelle]) => (
                <option key={valeur} value={valeur}>
                  {libelle}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs">
            Référence
            <input
              className="bo-champ"
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder={numero}
            />
          </label>
          <button
            type="button"
            onClick={enregistrer}
            disabled={occupe || !(Number(montant) > 0)}
            className="bo-bouton border-[var(--success)]/40 text-[var(--success)] sm:col-span-4 sm:w-fit"
          >
            {occupe ? "Enregistrement…" : "Enregistrer le règlement"}
          </button>
        </div>
      )}

      {message && <p className="text-xs text-[var(--muted)]">{message}</p>}
    </div>
  );
}
