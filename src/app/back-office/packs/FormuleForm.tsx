"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { plageDureeLisible } from "@/lib/heure";

/**
 * Modifier une formule sans passer par un développeur : son nom, son texte
 * d'accroche, la durée annoncée, sa mise en ligne.
 *
 * Pas de suppression : une formule est référencée par les rendez-vous et
 * les factures qu'elle a produits. « Retirer de la vente » la fait
 * disparaître du site et de la réservation sans toucher au passé.
 */
export default function FormuleForm({
  pack,
}: {
  pack: { id: string; nom: string; description: string | null; dureeMinMinutes: number; dureeMaxMinutes: number; actif: boolean };
}) {
  const router = useRouter();
  const [nom, setNom] = useState(pack.nom);
  const [description, setDescription] = useState(pack.description ?? "");
  const [dureeMin, setDureeMin] = useState(String(pack.dureeMinMinutes));
  const [dureeMax, setDureeMax] = useState(String(pack.dureeMaxMinutes));
  const [enCours, setEnCours] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  const modifie =
    nom !== pack.nom ||
    description !== (pack.description ?? "") ||
    dureeMin !== String(pack.dureeMinMinutes) ||
    dureeMax !== String(pack.dureeMaxMinutes);

  async function envoyer(corps: Record<string, unknown>, succes: string) {
    setEnCours(true);
    setErreur(null);
    setMessage(null);
    const res = await fetch(`/api/packs/${pack.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(corps),
    });
    setEnCours(false);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setErreur(data.error ?? "Modification impossible.");
      return;
    }
    setMessage(succes);
    router.refresh();
  }

  const champ = "rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm";
  const minutes = Number(dureeMin);
  const maximum = Number(dureeMax);

  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="flex flex-col gap-1 text-sm lg:col-span-2">
          <span className="text-[var(--muted)]">Nom de la formule</span>
          <input value={nom} onChange={(e) => setNom(e.target.value)} className={champ} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-[var(--muted)]">Durée mini (minutes)</span>
          <input inputMode="numeric" value={dureeMin} onChange={(e) => setDureeMin(e.target.value)} className={champ} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-[var(--muted)]">Durée maxi (minutes)</span>
          <input inputMode="numeric" value={dureeMax} onChange={(e) => setDureeMax(e.target.value)} className={champ} />
        </label>
      </div>
      <label className="flex flex-col gap-1 text-sm">
        <span className="text-[var(--muted)]">Description affichée au client</span>
        <textarea
          rows={2}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className={`${champ} resize-y`}
        />
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={enCours || !modifie}
          onClick={() =>
            envoyer(
              { nom, description, dureeMinMinutes: Number(dureeMin), dureeMaxMinutes: Number(dureeMax) },
              "Formule enregistrée."
            )
          }
          className="rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-medium transition hover:bg-[var(--accent-2)] disabled:opacity-40"
        >
          {enCours ? "Enregistrement…" : "Enregistrer"}
        </button>
        <button
          type="button"
          disabled={enCours}
          onClick={() =>
            envoyer(
              { actif: !pack.actif },
              pack.actif ? "Formule retirée de la vente." : "Formule remise en vente."
            )
          }
          className="rounded-xl border border-[var(--border)] px-3 py-2 text-xs transition hover:border-[var(--accent)]/60 disabled:opacity-50"
        >
          {pack.actif ? "Retirer de la vente" : "Remettre en vente"}
        </button>
        <span className="text-xs text-[var(--muted)]">
          {Number.isFinite(minutes) && Number.isFinite(maximum) && minutes > 0 && maximum >= minutes
            ? `Affiché au client : ${plageDureeLisible(minutes, maximum)}`
            : "Durées à corriger"}
        </span>
        {message && <span className="text-xs text-[var(--success)]">{message}</span>}
        {erreur && <span className="text-xs text-[var(--danger)]">{erreur}</span>}
      </div>
    </div>
  );
}
