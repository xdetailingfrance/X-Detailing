"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

/** Temps laissé aux laveurs pour accepter. Les demandes déjà parties gardent leur heure. */
export default function ReglageDelai({ initial }: { initial: number }) {
  const router = useRouter();
  const [delai, setDelai] = useState(String(initial));
  const [occupe, setOccupe] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function enregistrer() {
    setOccupe(true);
    const reponse = await fetch("/api/reglages", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ delaiAcceptationMinutes: Number(delai) }),
    });
    const donnees = await reponse.json().catch(() => null);
    setOccupe(false);
    setMessage(reponse.ok ? "Enregistré." : (donnees?.error ?? "Enregistrement impossible."));
    if (reponse.ok) router.refresh();
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-sm">
          Temps pour accepter une demande (minutes)
          <input type="number" min={30} max={720} className="bo-champ w-40 tabular-nums" value={delai} onChange={(e) => setDelai(e.target.value)} />
        </label>
        <button type="button" onClick={() => void enregistrer()} disabled={occupe} className="bo-bouton">
          Enregistrer
        </button>
      </div>
      <p className="text-xs text-[var(--muted)]">
        L&apos;acompte est bloqué sur la carte du client, et débité quand un laveur accepte. Sans réponse à temps, la
        demande s&apos;annule, le client est prévenu et rien n&apos;est débité. Entre 20 h et 8 h, le délai court
        jusqu&apos;à 10 h au moins. La réponse est toujours due avant l&apos;heure du lavage.
      </p>
      {message && <p className="text-sm text-[var(--muted)]">{message}</p>}
    </div>
  );
}
