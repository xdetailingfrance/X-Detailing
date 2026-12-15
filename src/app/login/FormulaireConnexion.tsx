"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

const CHAMP =
  "h-[52px] rounded-[14px] border border-[rgba(11,9,18,0.14)] bg-white px-4 text-base text-[#0B0912] placeholder:text-[#9A95A8] transition focus:border-[#7C3AED] focus:outline-none focus:ring-4 focus:ring-[rgba(124,58,237,0.14)]";

export default function FormulaireConnexion() {
  const router = useRouter();
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErreur(null);
    setEnCours(true);

    const donnees = new FormData(event.currentTarget);
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: donnees.get("email"),
        motDePasse: donnees.get("motDePasse"),
      }),
    });

    if (!res.ok) {
      setEnCours(false);
      const data = await res.json().catch(() => ({}));
      setErreur(data.error ?? "Connexion impossible");
      return;
    }

    const { role } = await res.json();
    router.push(role === "OPERATEUR" ? "/operateur" : "/back-office");
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="login-entree flex flex-col gap-4 [animation-delay:.12s]">
      <div className="flex flex-col gap-2">
        <label htmlFor="login-email" className="text-sm font-semibold">
          E-mail
        </label>
        <input
          id="login-email"
          name="email"
          type="email"
          required
          autoComplete="username"
          placeholder="vous@entreprise.fr"
          className={CHAMP}
        />
      </div>
      <div className="flex flex-col gap-2">
        <label htmlFor="login-mot-de-passe" className="text-sm font-semibold">
          Mot de passe
        </label>
        <input
          id="login-mot-de-passe"
          name="motDePasse"
          type="password"
          required
          autoComplete="current-password"
          placeholder="••••••••"
          className={CHAMP}
        />
      </div>
      {erreur && (
        <p role="alert" className="text-sm text-[#B91C1C]">
          {erreur}
        </p>
      )}
      <button
        type="submit"
        disabled={enCours}
        className="h-14 cursor-pointer rounded-full bg-[#0B0912] text-[17px] font-semibold text-white transition duration-300 hover:-translate-y-0.5 hover:shadow-[0_0_0_6px_rgba(124,58,237,0.14),0_18px_40px_-12px_rgba(124,58,237,0.7)] disabled:cursor-default disabled:opacity-50 disabled:hover:translate-y-0 disabled:hover:shadow-none"
      >
        {enCours ? "Connexion…" : "Se connecter"}
      </button>
    </form>
  );
}
