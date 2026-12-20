"use client";

import { useState } from "react";

export default function BoutonStripe({ reprendre }: { reprendre: boolean }) {
  const [erreur, setErreur] = useState<string | null>(null);
  const [occupe, setOccupe] = useState(false);
  async function ouvrir() {
    setOccupe(true);
    setErreur(null);
    const reponse = await fetch("/api/operateur/licence", { method: "POST" }).catch(() => null);
    const corps = await reponse?.json().catch(() => null);
    if (corps?.url) return window.location.assign(corps.url);
    setErreur(corps?.error ?? "Connexion impossible. Réessayez.");
    setOccupe(false);
  }
  return (
    <div className="flex flex-col items-start gap-2">
      <button type="button" onClick={ouvrir} disabled={occupe} className="rounded-full bg-[var(--accent-2)] px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-40">
        {occupe ? "Ouverture…" : reprendre ? "Reprendre avec Stripe" : "Connecter mon compte Stripe"}
      </button>
      {erreur && <p role="alert" className="text-sm text-[var(--danger)]">{erreur}</p>}
    </div>
  );
}
