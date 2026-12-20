"use client";

import { useState } from "react";

export default function ChoixMotDePasse({ jeton, licencie }: { jeton: string; licencie: boolean }) {
  const [motDePasse, setMotDePasse] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [occupe, setOccupe] = useState(false);
  const [fait, setFait] = useState(false);
  const pret = motDePasse.length >= 10 && motDePasse === confirmation;

  async function creer(e: React.FormEvent) {
    e.preventDefault();
    if (!pret || occupe) return;
    setOccupe(true);
    setErreur(null);
    const reponse = await fetch("/api/licence/acces", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jeton, motDePasse }) }).catch(() => null);
    const corps = await reponse?.json().catch(() => null);
    setOccupe(false);
    if (reponse?.ok) setFait(true);
    else setErreur(corps?.error ?? "La création de l'accès a échoué. Réessayez.");
  }

  if (fait)
    return (
      <div role="status" className="flex flex-col gap-3">
        <p className="text-sm leading-relaxed">Votre accès est créé. Connectez-vous dans l&apos;application X Detailing{licencie ? <>, puis ouvrez « Ma licence » dans votre profil pour terminer la connexion à Stripe.</> : "."}</p>
        <a href="xdetailing://connexion" className="rounded-full bg-[var(--accent-2)] px-6 py-3 text-center text-sm font-semibold text-white">Ouvrir l&apos;application</a>
        <a href="/login" className="text-center text-sm text-[var(--muted)] underline">Me connecter sur le site</a>
      </div>
    );

  return (
    <form className="flex flex-col gap-4" onSubmit={creer}>
      <label className="flex flex-col gap-1 text-sm">
        Mot de passe
        <input type="password" className="bo-champ" value={motDePasse} onChange={(e) => setMotDePasse(e.target.value)} autoComplete="new-password" />
        <span className="text-xs text-[var(--muted)]">Dix caractères au minimum.</span>
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Confirmez-le
        <input type="password" className="bo-champ" value={confirmation} onChange={(e) => setConfirmation(e.target.value)} autoComplete="new-password" />
        {confirmation && motDePasse !== confirmation && <span className="text-xs text-[var(--danger)]">Les deux saisies diffèrent.</span>}
      </label>
      {erreur && <p role="alert" className="text-sm text-[var(--danger)]">{erreur}</p>}
      <button type="submit" disabled={!pret || occupe} className="rounded-full bg-[var(--accent-2)] px-6 py-3 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40">
        {occupe ? "Création…" : "Créer mon accès"}
      </button>
    </form>
  );
}
