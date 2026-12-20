"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { formatParis } from "@/lib/heure";

export type LigneCode = { code: string; pourcent: number; fin: string | null; premiereReservation: boolean; actif: boolean; expire: boolean; utilisations: number };

export default function CodesPromo({ codes }: { codes: LigneCode[] }) {
  const router = useRouter();
  const [enCours, setEnCours] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  async function basculer(c: LigneCode) {
    setEnCours(c.code);
    setErreur(null);
    const res = await fetch(`/api/promotions/codes/${encodeURIComponent(c.code)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ actif: !c.actif }),
    });
    setEnCours(null);
    if (!res.ok) return setErreur((await res.json().catch(() => null))?.error ?? "Opération impossible.");
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-2">
      {erreur && <p className="text-sm text-[var(--danger)]">{erreur}</p>}
      {codes.map((c) => (
        <div key={c.code} className="bo-panneau flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4">
          <div className="min-w-0">
            <p className="font-medium">
              {c.code} · −{c.pourcent.toLocaleString("fr-FR")} %
            </p>
            <p className="mt-1 text-xs text-[var(--muted)]">
              {[
                c.expire ? "Terminé" : c.actif ? "En cours" : "Arrêté",
                c.premiereReservation ? "première réservation dans l'application" : "toutes les réservations dans l'application",
                // La borne est le premier instant où il ne vaut plus.
                c.fin && `jusqu'au ${formatParis(new Date(new Date(c.fin).getTime() - 1), { dateStyle: "short" })} inclus`,
                `${c.utilisations} réservation${c.utilisations > 1 ? "s" : ""}`,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
          {!c.expire && (
            <button
              type="button"
              disabled={enCours === c.code}
              onClick={() => void basculer(c)}
              className="rounded-xl border border-[var(--border)] px-3 py-1.5 text-xs transition hover:border-[var(--accent)]/60 disabled:opacity-50"
            >
              {c.actif ? "Arrêter" : "Réactiver"}
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
