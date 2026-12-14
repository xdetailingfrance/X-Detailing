"use client";

import { useState } from "react";
import { normaliserSiret, siretValide } from "@/lib/pro";

/**
 * Le formulaire de demande.
 *
 * Il ne crée aucun accès : il crée une société en attente dans le
 * back-office. Un formulaire public qui ouvrirait un compte ouvrirait aussi
 * la porte à n'importe qui.
 */
export default function DemandeEspacePro() {
  const [siret, setSiret] = useState("");
  const [raisonSociale, setRaisonSociale] = useState("");
  const [contact, setContact] = useState("");
  const [email, setEmail] = useState("");
  const [telephone, setTelephone] = useState("");
  const [message, setMessage] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoye, setEnvoye] = useState(false);
  const [occupe, setOccupe] = useState(false);
  const [trouve, setTrouve] = useState<string | null>(null);

  // Le registre public complète la raison sociale dès que le SIRET est
  // complet : quatorze chiffres, et le reste se remplit tout seul.
  async function majSiret(valeur: string) {
    const normalise = normaliserSiret(valeur);
    setSiret(normalise);
    setTrouve(null);
    if (!siretValide(normalise)) return;
    const reponse = await fetch(`/api/pro-public/siret/${normalise}`);
    if (!reponse.ok) return;
    const fiche = await reponse.json().catch(() => null);
    if (fiche?.raisonSociale) {
      setRaisonSociale(fiche.raisonSociale);
      setTrouve([fiche.raisonSociale, fiche.ville].filter(Boolean).join(" — "));
    }
  }

  async function envoyer() {
    if (occupe) return;
    setOccupe(true);
    setErreur(null);
    const reponse = await fetch("/api/pro-public/demande", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ siret, raisonSociale, contact, email, telephone, message }),
    });
    const donnees = await reponse.json().catch(() => null);
    setOccupe(false);
    if (!reponse.ok) {
      setErreur(donnees?.error ?? "L'envoi a échoué. Appelez-nous, ce sera plus rapide.");
      return;
    }
    setEnvoye(true);
  }

  if (envoye) {
    return (
      <div className="bo-panneau rounded-2xl p-6">
        <p className="text-lg font-medium">C&apos;est noté, merci.</p>
        <p className="mt-2 text-sm leading-relaxed text-[var(--muted)]">
          Nous revenons vers vous très vite pour caler la grille de prix et vos sites d&apos;intervention. Votre espace
          s&apos;ouvrira à ce moment-là.
        </p>
      </div>
    );
  }

  return (
    <div className="bo-panneau flex flex-col gap-4 rounded-2xl p-5 md:p-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm">
          SIRET
          <input
            className="bo-champ tabular-nums"
            value={siret}
            onChange={(e) => majSiret(e.target.value)}
            inputMode="numeric"
            placeholder="14 chiffres"
          />
          {trouve && <span className="text-xs text-[var(--success)]">{trouve}</span>}
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Raison sociale
          <input className="bo-champ" value={raisonSociale} onChange={(e) => setRaisonSociale(e.target.value)} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Votre nom
          <input className="bo-champ" value={contact} onChange={(e) => setContact(e.target.value)} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Téléphone
          <input
            className="bo-champ"
            value={telephone}
            onChange={(e) => setTelephone(e.target.value)}
            inputMode="tel"
            autoComplete="tel"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm sm:col-span-2">
          Adresse e-mail
          <input
            type="email"
            className="bo-champ"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm sm:col-span-2">
          Votre besoin <span className="text-xs text-[var(--muted)]">(facultatif)</span>
          <textarea
            className="bo-champ min-h-24"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Combien de véhicules par mois, sur quels sites, quelles prestations…"
          />
        </label>
      </div>

      {erreur && <p className="text-sm text-[var(--danger)]">{erreur}</p>}

      <button
        type="button"
        onClick={envoyer}
        disabled={occupe || !siretValide(siret) || !email || !contact || !telephone}
        className="w-fit rounded-full bg-[var(--accent-2)] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-40"
      >
        {occupe ? "Envoi…" : "Envoyer ma demande"}
      </button>
      <p className="text-xs text-[var(--muted)]">
        Ces informations servent uniquement à préparer votre contrat. Aucun accès n&apos;est créé par ce formulaire.
      </p>
    </div>
  );
}
