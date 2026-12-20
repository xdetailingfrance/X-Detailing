"use client";

import { useState } from "react";

/** Envoie au laveur le lien où il choisit lui-même son mot de passe. */
export default function AccesLaveur({ operateurId, nom, email, envoye }: { operateurId: string; nom: string; email: string | null; envoye: boolean }) {
  const [adresse, setAdresse] = useState(email ?? "");
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [resultat, setResultat] = useState<{ lien: string; envoye: boolean } | null>(null);

  async function envoyer(e: React.FormEvent) {
    e.preventDefault();
    setEnCours(true);
    setErreur(null);
    setResultat(null);
    const reponse = await fetch(`/api/operateurs/${operateurId}/acces`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: adresse }),
    }).catch(() => null);
    const corps = await reponse?.json().catch(() => null);
    setEnCours(false);
    if (reponse?.ok && corps) setResultat(corps);
    else setErreur(corps?.error ?? "L'envoi a échoué. Réessayez.");
  }

  return (
    <form onSubmit={envoyer} className="flex min-w-56 flex-col items-start gap-2">
      <input
        type="email"
        required
        value={adresse}
        onChange={(e) => setAdresse(e.target.value)}
        placeholder="E-mail du laveur"
        aria-label={`E-mail de ${nom}`}
        className="w-full rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2 py-1"
      />
      <button type="submit" disabled={enCours} className="rounded-md bg-[var(--accent)] px-3 py-1 text-xs font-medium transition hover:bg-[var(--accent-2)] disabled:opacity-50">
        {enCours ? "Envoi…" : envoye || resultat ? "Renvoyer l'accès" : "Envoyer l'accès"}
      </button>
      {erreur && <p role="alert" className="text-xs text-[var(--danger)]">{erreur}</p>}
      {resultat?.envoye && <p role="status" className="text-xs text-[var(--success)]">Lien envoyé. Il vaut sept jours et sert une fois.</p>}
      {resultat && !resultat.envoye && (
        <p role="status" className="text-xs">
          L&apos;e-mail n&apos;est pas parti. Transmettez-lui ce lien, valable sept jours :{" "}
          <span className="select-all break-all">{window.location.origin + resultat.lien}</span>
        </p>
      )}
      {envoye && !resultat && !erreur && <p className="text-xs text-[var(--muted)]">Lien déjà envoyé, mot de passe pas encore choisi.</p>}
    </form>
  );
}
