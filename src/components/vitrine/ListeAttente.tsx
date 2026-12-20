"use client";

import { useState } from "react";

/** Commune pas encore desservie : l'adresse e-mail, et rien à payer. */
export default function ListeAttente({ ville, codePostal }: { ville: string; codePostal: string }) {
  const [email, setEmail] = useState("");
  const [etat, setEtat] = useState<"saisie" | "envoi" | "fait">("saisie");
  const [erreur, setErreur] = useState<string | null>(null);

  async function envoyer() {
    setEtat("envoi");
    setErreur(null);
    try {
      const res = await fetch("/api/reservation/attente", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, ville, codePostal }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error);
      setEtat("fait");
    } catch (e) {
      setErreur((e instanceof Error && e.message) || "Inscription impossible pour le moment.");
      setEtat("saisie");
    }
  }

  // Ce bloc s'affiche aussi dans le formulaire de réservation : pas de
  // <form> imbriqué, la touche Entrée est traitée ici.
  return (
    <div role="status" style={{ borderRadius: "18px", border: "1px solid rgba(11,9,18,.1)", background: "#FAFAFC", padding: "18px 20px", display: "flex", flexDirection: "column", gap: "10px", color: "#0B0912" }}>
      <strong style={{ fontSize: "17px" }}>X Detailing arrive bientôt dans votre ville.</strong>
      {etat === "fait" ? (
        <span style={{ fontSize: "15px" }}>C&apos;est noté. Vous recevrez un e-mail à l&apos;ouverture à {ville}.</span>
      ) : (
        <>
          <span style={{ fontSize: "15px", color: "#4A4458" }}>Laissez votre e-mail, on vous prévient dès l&apos;ouverture à {ville}.</span>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
            <input
              type="email"
              autoComplete="email"
              aria-label="Votre e-mail"
              placeholder="Votre e-mail"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== "Enter") return;
                e.preventDefault();
                void envoyer();
              }}
              style={{ flex: "1 1 200px", minWidth: 0, height: "46px", borderRadius: "999px", border: "1px solid rgba(11,9,18,.18)", padding: "0 18px", fontSize: "16px", background: "#fff", color: "#0B0912" }}
            />
            <button
              type="button"
              onClick={() => void envoyer()}
              disabled={etat === "envoi" || !email.trim()}
              style={{ height: "46px", borderRadius: "999px", border: 0, padding: "0 22px", fontSize: "15px", fontWeight: 600, background: "#0B0912", color: "#fff", cursor: "pointer", opacity: email.trim() ? 1 : 0.5 }}
            >
              Me prévenir
            </button>
          </div>
          <span style={{ fontSize: "13px", color: "#5E5870" }}>
            Un seul usage : vous prévenir. <a href="/confidentialite" style={{ textDecoration: "underline" }}>Confidentialité</a>
          </span>
        </>
      )}
      {erreur && <span role="alert" style={{ fontSize: "14px", color: "#B42318" }}>{erreur}</span>}
    </div>
  );
}
