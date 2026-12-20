"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function Repondre({ id }: { id: string }) {
  const router = useRouter();
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  async function repondre(accepter: boolean) {
    if (occupe) return;
    setOccupe(true);
    setErreur(null);
    const r = await fetch(`/api/operateur/demandes/${id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ accepter }) }).catch(() => null);
    if (r?.ok) return router.push(accepter ? `/operateur/rendez-vous/${id}` : "/operateur");
    setErreur((await r?.json().catch(() => null))?.error ?? "Réponse non envoyée. Réessayez.");
    setOccupe(false);
  }

  return (
    <div className="flex flex-col gap-3">
      {erreur && <p role="alert" className="text-sm text-[var(--warning)]">{erreur}</p>}
      <button type="button" disabled={occupe} onClick={() => void repondre(true)} className="rounded-full bg-[var(--accent-2)] px-5 py-3 font-semibold text-white disabled:opacity-40">
        Je prends ce lavage
      </button>
      <button type="button" disabled={occupe} onClick={() => void repondre(false)} className="rounded-full border border-[var(--border)] px-5 py-3 disabled:opacity-40">
        Je ne peux pas
      </button>
    </div>
  );
}
