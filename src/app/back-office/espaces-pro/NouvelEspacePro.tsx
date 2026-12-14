"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { normaliserSiret, siretValide } from "@/lib/pro";

/**
 * Ouvrir un espace depuis un SIRET.
 *
 * Deux minutes, c'est l'objectif : un SIRET, le registre fait le reste, et
 * l'espace existe. « Espace de démonstration » le marque comme tel — il ne
 * compte alors jamais dans le chiffre d'affaires, ce qui permet de montrer
 * un espace à son nom à un prospect sans fausser les indicateurs.
 */
export default function NouvelEspacePro() {
  const router = useRouter();
  const [siret, setSiret] = useState("");
  const [fiche, setFiche] = useState<Record<string, string | null> | null>(null);
  const [raisonSociale, setRaisonSociale] = useState("");
  const [responsable, setResponsable] = useState("");
  const [email, setEmail] = useState("");
  const [telephone, setTelephone] = useState("");
  const [demo, setDemo] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [occupe, setOccupe] = useState(false);

  async function chercher() {
    const normalise = normaliserSiret(siret);
    if (!siretValide(normalise)) {
      setMessage("Le SIRET doit comporter quatorze chiffres.");
      return;
    }
    setOccupe(true);
    setMessage(null);
    const reponse = await fetch(`/api/siret/${normalise}`);
    setOccupe(false);
    if (!reponse.ok) {
      // L'absence au registre n'empêche rien : la saisie manuelle prend le
      // relais, un client réel ne doit pas être refusé pour cette raison.
      setFiche({});
      setMessage("Société introuvable au registre — complétez à la main.");
      return;
    }
    const donnees = await reponse.json();
    setFiche(donnees);
    setRaisonSociale(donnees.raisonSociale ?? "");
  }

  async function creer() {
    if (occupe) return;
    setOccupe(true);
    setMessage(null);
    const reponse = await fetch("/api/entreprises", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        siret: normaliserSiret(siret),
        raisonSociale,
        siren: fiche?.siren ?? null,
        formeJuridique: fiche?.formeJuridique ?? null,
        codeNaf: fiche?.codeNaf ?? null,
        libelleNaf: fiche?.libelleNaf ?? null,
        adresseSiege: fiche?.adresse ?? null,
        codePostalSiege: fiche?.codePostal ?? null,
        villeSiege: fiche?.ville ?? null,
        emailFacturation: email || null,
        telephone: telephone || null,
        responsable: responsable || null,
        demo,
        statut: "EN_ATTENTE",
      }),
    });
    const donnees = await reponse.json().catch(() => null);
    setOccupe(false);
    if (!reponse.ok) {
      setMessage(donnees?.error ?? "Création impossible.");
      return;
    }
    router.push(`/back-office/espaces-pro/${donnees.id}`);
    router.refresh();
  }

  return (
    <div className="bo-panneau flex flex-col gap-4 rounded-2xl p-4 md:p-5">
      <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
        <label className="flex flex-col gap-1 text-sm">
          SIRET
          <input
            className="bo-champ tabular-nums"
            value={siret}
            onChange={(e) => setSiret(normaliserSiret(e.target.value))}
            inputMode="numeric"
            placeholder="14 chiffres"
          />
        </label>
        <button type="button" onClick={chercher} disabled={occupe} className="bo-bouton">
          {occupe ? "Recherche…" : "Chercher au registre"}
        </button>
      </div>

      {fiche && (
        <>
          {fiche.adresse && (
            <p className="text-xs text-[var(--muted)]">
              {fiche.adresse}, {fiche.codePostal} {fiche.ville}
              {fiche.libelleNaf ? ` · ${fiche.libelleNaf}` : ""}
            </p>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-sm">
              Raison sociale
              <input className="bo-champ" value={raisonSociale} onChange={(e) => setRaisonSociale(e.target.value)} />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              Responsable
              <input className="bo-champ" value={responsable} onChange={(e) => setResponsable(e.target.value)} />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              E-mail de facturation
              <input type="email" className="bo-champ" value={email} onChange={(e) => setEmail(e.target.value)} />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              Téléphone
              <input className="bo-champ" value={telephone} onChange={(e) => setTelephone(e.target.value)} />
            </label>
          </div>
          <label className="flex items-start gap-3 text-sm">
            <input type="checkbox" checked={demo} onChange={(e) => setDemo(e.target.checked)} className="mt-1" />
            <span>
              Espace de démonstration
              <span className="block text-xs text-[var(--muted)]">
                Jamais compté dans le chiffre d&apos;affaires B2B, et retiré par le nettoyage des données de démo.
              </span>
            </span>
          </label>
          <button
            type="button"
            onClick={creer}
            disabled={occupe || raisonSociale.trim().length < 2}
            className="w-fit rounded-full bg-[var(--accent-2)] px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-40"
          >
            Créer l&apos;espace
          </button>
        </>
      )}

      {message && <p className="text-sm text-[var(--warning)]">{message}</p>}
    </div>
  );
}
