"use client";

import { useState } from "react";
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
import { FORMULE_INDECISE, VEHICULES_CONTACT } from "@/lib/contact";

/**
 * Demande de réservation ou de devis.
 *
 * Elle part par e-mail à la direction, qui rappelle. Rien n'est réservé ici :
 * le créneau ferme se prend sur l'accueil.
 */
export default function FormulaireContact({ formules }: { formules: string[] }) {
  const [nom, setNom] = useState("");
  const [telephone, setTelephone] = useState("");
  const [email, setEmail] = useState("");
  const [ville, setVille] = useState("");
  const [formule, setFormule] = useState(formules[0] ?? FORMULE_INDECISE);
  const [vehicule, setVehicule] = useState<string>(VEHICULES_CONTACT[0]);
  const [message, setMessage] = useState("");
  // Piège à robots : invisible, donc vide chez un humain.
  const [site, setSite] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoye, setEnvoye] = useState(false);
  const [occupe, setOccupe] = useState(false);

  async function envoyer() {
    if (occupe) return;
    setOccupe(true);
    setErreur(null);
    const reponse = await fetch("/api/contact", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nom, telephone, email, ville, formule, vehicule, message, site }),
    }).catch(() => null);
    const donnees = await reponse?.json().catch(() => null);
    setOccupe(false);
    if (!reponse?.ok) {
      setErreur(donnees?.error ?? "L'envoi a échoué. Appelez-nous, ce sera plus rapide.");
      return;
    }
    setEnvoye(true);
  }

  if (envoye) {
    return (
      <Confirmation
        titre="C'est noté, merci."
        texte="Votre demande est bien partie. Nous revenons vers vous par téléphone ou WhatsApp pour fixer votre créneau."
      />
    );
  }

  return (
    <form
      style={GRILLE_FORMULAIRE}
      onSubmit={(e) => {
        e.preventDefault();
        envoyer();
      }}
    >
      <Champ libelle="Nom" pour="c-nom">
        <input
          className="field"
          id="c-nom"
          style={CHAMP}
          value={nom}
          onChange={(e) => setNom(e.target.value)}
          placeholder="Prénom Nom"
          autoComplete="name"
          required
        />
      </Champ>
      <Champ libelle="Téléphone" pour="c-tel">
        <input
          className="field"
          id="c-tel"
          type="tel"
          style={CHAMP}
          value={telephone}
          onChange={(e) => setTelephone(e.target.value)}
          placeholder="06 00 00 00 00"
          autoComplete="tel"
          required
        />
      </Champ>
      <Champ libelle="E-mail" pour="c-email">
        <input
          className="field"
          id="c-email"
          type="email"
          style={CHAMP}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="vous@email.fr"
          autoComplete="email"
          required
        />
      </Champ>
      <Champ libelle="Ville d'intervention" pour="c-ville">
        <input
          className="field"
          id="c-ville"
          style={CHAMP}
          value={ville}
          onChange={(e) => setVille(e.target.value)}
          placeholder="Mérignac, Pessac…"
          autoComplete="address-level2"
          required
        />
      </Champ>
      <Champ libelle="Formule souhaitée" pour="c-formule">
        <select
          className="field"
          id="c-formule"
          style={{ ...CHAMP, padding: "0 14px" }}
          value={formule}
          onChange={(e) => setFormule(e.target.value)}
        >
          {[...formules, FORMULE_INDECISE].map((f) => (
            <option key={f}>{f}</option>
          ))}
        </select>
      </Champ>
      <Champ libelle="Type de véhicule" pour="c-vehicule">
        <select
          className="field"
          id="c-vehicule"
          style={{ ...CHAMP, padding: "0 14px" }}
          value={vehicule}
          onChange={(e) => setVehicule(e.target.value)}
        >
          {VEHICULES_CONTACT.map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </Champ>
      <Champ libelle={<>Message {FACULTATIF}</>} pour="c-message" large>
        <textarea
          className="field"
          id="c-message"
          rows={4}
          style={ZONE_TEXTE}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Modèle du véhicule, disponibilités, état particulier…"
        />
      </Champ>
      <div aria-hidden="true" style={{ position: "absolute", left: "-9999px", width: "1px", height: "1px", overflow: "hidden" }}>
        <label htmlFor="c-site">Ne pas remplir</label>
        <input id="c-site" tabIndex={-1} autoComplete="off" value={site} onChange={(e) => setSite(e.target.value)} />
      </div>

      {erreur && <Erreur>{erreur}</Erreur>}

      <button
        className="btn"
        type="submit"
        disabled={occupe}
        style={{ ...BOUTON_ENVOI, opacity: occupe ? 0.6 : 1 }}
      >
        {occupe ? "Envoi…" : "Envoyer ma demande"}
      </button>
    </form>
  );
}
