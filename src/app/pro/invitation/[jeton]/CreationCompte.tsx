"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

/**
 * Le choix du mot de passe.
 *
 * Nous n'en fabriquons jamais un à la place de l'utilisateur, et nous ne
 * l'envoyons jamais par e-mail : il est choisi ici, haché, et la session
 * s'ouvre dans la foulée.
 */
export default function CreationCompte({ jeton }: { jeton: string }) {
  const router = useRouter();
  const [nom, setNom] = useState("");
  const [motDePasse, setMotDePasse] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [occupe, setOccupe] = useState(false);

  const assezLong = motDePasse.length >= 10;
  const identiques = motDePasse.length > 0 && motDePasse === confirmation;

  async function creer() {
    if (!assezLong || !identiques || occupe) return;
    setOccupe(true);
    setErreur(null);
    const reponse = await fetch("/api/pro-public/invitation", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jeton, motDePasse, nom }),
    });
    const donnees = await reponse.json().catch(() => null);
    if (!reponse.ok) {
      setErreur(donnees?.error ?? "La création du compte a échoué.");
      setOccupe(false);
      return;
    }
    router.push(donnees?.role === "PRO_COMPTABLE" ? "/espace-pro/factures" : "/espace-pro");
    router.refresh();
  }

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        creer();
      }}
    >
      <label className="flex flex-col gap-1 text-sm">
        Votre nom
        <input className="bo-champ" value={nom} onChange={(e) => setNom(e.target.value)} autoComplete="name" />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Choisissez un mot de passe
        <input
          type="password"
          className="bo-champ"
          value={motDePasse}
          onChange={(e) => setMotDePasse(e.target.value)}
          autoComplete="new-password"
        />
        <span className={`text-xs ${assezLong ? "text-[var(--success)]" : "text-[var(--muted)]"}`}>
          Dix caractères au minimum.
        </span>
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Confirmez-le
        <input
          type="password"
          className="bo-champ"
          value={confirmation}
          onChange={(e) => setConfirmation(e.target.value)}
          autoComplete="new-password"
        />
        {confirmation.length > 0 && !identiques && (
          <span className="text-xs text-[var(--danger)]">Les deux saisies diffèrent.</span>
        )}
      </label>

      {erreur && <p className="text-sm text-[var(--danger)]">{erreur}</p>}

      <button
        type="submit"
        disabled={!assezLong || !identiques || occupe}
        className="rounded-full bg-[var(--accent-2)] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-40"
      >
        {occupe ? "Création…" : "Créer mon accès"}
      </button>
    </form>
  );
}
