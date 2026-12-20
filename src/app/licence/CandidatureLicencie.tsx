"use client";

import Link from "next/link";
import { useState } from "react";
import { BOUTON_ENVOI, CHAMP, Champ, Confirmation, Erreur, FACULTATIF, GRILLE_FORMULAIRE, ZONE_TEXTE } from "@/components/vitrine/champs";

const TAILLE_MAX = 4 * 1024 * 1024;

export default function CandidatureLicencie() {
  const [tva, setTva] = useState("non");
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoye, setEnvoye] = useState<{ attestation: boolean | null } | null>(null);
  const [occupe, setOccupe] = useState(false);

  async function envoyer(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (occupe) return;
    const donnees = new FormData(e.currentTarget);
    const fichier = donnees.get("assurance");
    if (fichier instanceof File && fichier.size > TAILLE_MAX) return setErreur("L'attestation est trop lourde : 4 Mo maximum.");
    setOccupe(true);
    setErreur(null);
    try {
      const reponse = await fetch("/api/licence", { method: "POST", body: donnees });
      const corps = await reponse.json().catch(() => null);
      if (reponse.ok) setEnvoye({ attestation: corps?.attestation ?? null });
      else setErreur(corps?.error ?? "L'envoi a échoué. Réessayez.");
    } catch {
      setErreur("Pas de connexion. Réessayez.");
    }
    setOccupe(false);
  }

  if (envoye)
    return (
      <Confirmation
        titre="Votre dossier est bien arrivé."
        texte={`X Detailing le lit et revient vers vous.${envoye.attestation === false ? " L'attestation d'assurance n'a pas pu être enregistrée : gardez-la sous la main, elle vous sera redemandée." : ""}`}
      />
    );

  const champ = (nom: string, libelle: string, plus: React.InputHTMLAttributes<HTMLInputElement> & { large?: boolean } = {}) => {
    const { large, ...reste } = plus;
    return (
      <Champ libelle={libelle} pour={nom} large={large}>
        <input className="field" id={nom} name={nom} style={CHAMP} required {...reste} />
      </Champ>
    );
  };

  return (
    <form style={GRILLE_FORMULAIRE} onSubmit={envoyer}>
      {champ("prenom", "Prénom", { autoComplete: "given-name", maxLength: 60 })}
      {champ("nom", "Nom", { autoComplete: "family-name", maxLength: 60 })}
      {champ("email", "E-mail", { type: "email", autoComplete: "email" })}
      {champ("telephone", "Téléphone", { type: "tel", autoComplete: "tel" })}
      {champ("dateNaissance", "Date de naissance", { type: "date", autoComplete: "bday" })}
      {champ("raisonSociale", "Nom de l'entreprise", { autoComplete: "organization" })}
      <Champ libelle="Statut" pour="statutJuridique">
        <select className="field" id="statutJuridique" name="statutJuridique" style={CHAMP}>
          <option value="AUTO_ENTREPRENEUR">Auto-entrepreneur</option>
          <option value="SOCIETE">Société</option>
        </select>
      </Champ>
      {champ("siret", "SIRET", { inputMode: "numeric", placeholder: "14 chiffres", autoComplete: "off" })}
      <Champ libelle="Assujetti à la TVA" pour="assujettiTva">
        <select className="field" id="assujettiTva" name="assujettiTva" style={CHAMP} value={tva} onChange={(e) => setTva(e.target.value)}>
          <option value="non">Non</option>
          <option value="oui">Oui</option>
        </select>
      </Champ>
      {tva === "oui" && champ("numeroTva", "Numéro de TVA", { placeholder: "FR…", autoComplete: "off" })}
      {champ("adresse", "Adresse", { large: true, autoComplete: "street-address" })}
      {champ("codePostal", "Code postal", { inputMode: "numeric", pattern: "[0-9]{5}", autoComplete: "postal-code" })}
      {champ("ville", "Ville", { autoComplete: "address-level2" })}
      {champ("villeSouhaitee", "Secteur souhaité", { large: true, placeholder: "Votre ville, ou un secteur ouvert" })}
      {champ("assurance", "Attestation RC pro (PDF ou photo, 4 Mo maximum)", { type: "file", accept: "application/pdf,image/jpeg,image/png,image/webp" })}
      {champ("assuranceExpireLe", "Assurance valable jusqu'au", { type: "date" })}
      <Champ libelle={<>Un mot sur vous {FACULTATIF}</>} pour="message" large>
        <textarea className="field" id="message" name="message" rows={4} maxLength={1000} style={ZONE_TEXTE} placeholder="Expérience, matériel, véhicule…" />
      </Champ>
      <p style={{ gridColumn: "1 / -1", margin: 0, fontSize: "14px", lineHeight: 1.55, color: "#5E5870" }}>
        Ces informations servent à étudier votre candidature. Votre IBAN ne vous est pas demandé ici : vous le donnerez à Stripe, si votre dossier est accepté.{" "}
        <Link href="/confidentialite" style={{ textDecoration: "underline" }}>Confidentialité</Link>
      </p>
      {erreur && <Erreur>{erreur}</Erreur>}
      <button className="btn" type="submit" disabled={occupe} style={{ ...BOUTON_ENVOI, opacity: occupe ? 0.45 : 1 }}>
        {occupe ? "Envoi…" : "Envoyer mon dossier"}
      </button>
    </form>
  );
}
