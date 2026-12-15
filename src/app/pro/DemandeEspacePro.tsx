"use client";

import { useState } from "react";
import { normaliserSiret, siretValide } from "@/lib/pro";
import {
  BOUTON_ENVOI,
  CHAMP,
  Champ,
  Confirmation,
  Erreur,
  FACULTATIF,
  GRILLE_FORMULAIRE,
  ZONE_TEXTE,
} from "@/components/vitrine/champs";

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
      <Confirmation
        titre="C'est noté, merci."
        texte="Nous revenons vers vous très vite pour caler la grille de prix et vos sites d'intervention. Votre espace s'ouvrira à ce moment-là."
      />
    );
  }

  const incomplet = !siretValide(siret) || !email || !contact || !telephone;

  return (
    <form
      style={GRILLE_FORMULAIRE}
      onSubmit={(e) => {
        e.preventDefault();
        if (!incomplet) envoyer();
      }}
    >
      <Champ libelle="SIRET" pour="siret">
        <input
          className="field"
          id="siret"
          style={{ ...CHAMP, fontVariantNumeric: "tabular-nums" }}
          value={siret}
          onChange={(e) => majSiret(e.target.value)}
          inputMode="numeric"
          placeholder="14 chiffres"
          autoComplete="off"
          required
        />
        {trouve && <span style={{ fontSize: "13px", color: "#0F7B4A" }}>{trouve}</span>}
      </Champ>
      <Champ libelle="Raison sociale" pour="raison">
        <input
          className="field"
          id="raison"
          style={CHAMP}
          value={raisonSociale}
          onChange={(e) => setRaisonSociale(e.target.value)}
          placeholder="Votre entreprise"
          autoComplete="organization"
        />
      </Champ>
      <Champ libelle="Nom" pour="nom">
        <input
          className="field"
          id="nom"
          style={CHAMP}
          value={contact}
          onChange={(e) => setContact(e.target.value)}
          placeholder="Prénom Nom"
          autoComplete="name"
          required
        />
      </Champ>
      <Champ libelle="Téléphone" pour="tel">
        <input
          className="field"
          id="tel"
          type="tel"
          style={CHAMP}
          value={telephone}
          onChange={(e) => setTelephone(e.target.value)}
          placeholder="06 00 00 00 00"
          autoComplete="tel"
          required
        />
      </Champ>
      <Champ libelle="E-mail professionnel" pour="email" large>
        <input
          className="field"
          id="email"
          type="email"
          style={CHAMP}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="vous@entreprise.fr"
          autoComplete="email"
          required
        />
      </Champ>
      <Champ libelle={<>Votre besoin {FACULTATIF}</>} pour="besoin" large>
        <textarea
          className="field"
          id="besoin"
          rows={4}
          style={ZONE_TEXTE}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Nombre de véhicules, sites, fréquence…"
        />
      </Champ>

      {erreur && <Erreur>{erreur}</Erreur>}

      <button
        className="btn"
        type="submit"
        disabled={occupe || incomplet}
        style={{ ...BOUTON_ENVOI, opacity: occupe || incomplet ? 0.45 : 1, cursor: occupe || incomplet ? "not-allowed" : "pointer" }}
      >
        {occupe ? "Envoi…" : "Envoyer ma demande"}
      </button>
    </form>
  );
}
