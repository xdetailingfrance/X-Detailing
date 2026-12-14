"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Carte } from "@/components/pro/ui";

/**
 * Inviter un collègue, ou retirer un accès.
 *
 * Les trois rôles sont décrits en clair : « comptable » qui verrait le
 * planning serait une surprise désagréable, et « utilisateur » qui pourrait
 * inviter en serait une autre.
 */
const ROLES = [
  { valeur: "PRO_UTILISATEUR", libelle: "Utilisateur", aide: "Réserve et suit les rendez-vous de la société." },
  { valeur: "PRO_RESPONSABLE", libelle: "Responsable", aide: "Tout, y compris les factures, le contrat et les accès." },
  { valeur: "PRO_COMPTABLE", libelle: "Comptable", aide: "Les factures et les relevés seulement — aucun planning." },
];

export default function GestionEquipe(
  props: { mode: "inviter" } | { mode: "retirer"; id: string; libelle: string }
) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("PRO_UTILISATEUR");
  const [message, setMessage] = useState<string | null>(null);
  const [succes, setSucces] = useState<string | null>(null);
  const [occupe, setOccupe] = useState(false);

  async function retirer() {
    if (props.mode !== "retirer" || occupe) return;
    if (!window.confirm(`Retirer l'accès de ${props.libelle} ?`)) return;
    setOccupe(true);
    const reponse = await fetch(`/api/pro/equipe/${props.id}`, { method: "DELETE" });
    setOccupe(false);
    if (!reponse.ok) {
      const donnees = await reponse.json().catch(() => null);
      window.alert(donnees?.error ?? "Retrait impossible.");
      return;
    }
    router.refresh();
  }

  async function inviter() {
    if (occupe) return;
    setOccupe(true);
    setMessage(null);
    setSucces(null);
    const reponse = await fetch("/api/pro/equipe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, role }),
    });
    const donnees = await reponse.json().catch(() => null);
    setOccupe(false);
    if (!reponse.ok) {
      setMessage(donnees?.error ?? "L'invitation n'a pas pu être envoyée.");
      return;
    }
    setSucces(
      donnees?.envoye
        ? `Invitation envoyée à ${email}. Elle vaut sept jours.`
        : `Invitation créée pour ${email}, mais l'e-mail n'est pas parti : prévenez-la autrement.`
    );
    setEmail("");
    router.refresh();
  }

  if (props.mode === "retirer") {
    return (
      <button
        type="button"
        onClick={retirer}
        disabled={occupe}
        className="bo-bouton border-[var(--danger)]/40 text-[var(--danger)]"
      >
        Retirer
      </button>
    );
  }

  return (
    <Carte className="flex flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
        <label className="flex flex-col gap-1 text-sm">
          Adresse e-mail
          <input
            type="email"
            className="bo-champ"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="collegue@societe.fr"
          />
        </label>
        <button
          type="button"
          onClick={inviter}
          disabled={!email || occupe}
          className="self-end rounded-full bg-[var(--accent-2)] px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-40"
        >
          {occupe ? "Envoi…" : "Envoyer l'invitation"}
        </button>
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-xs font-semibold uppercase tracking-[0.18em] text-[var(--muted)]">Rôle</legend>
        {ROLES.map((r) => (
          <label
            key={r.valeur}
            className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 text-sm transition-colors ${
              role === r.valeur ? "border-[var(--accent)] bg-[var(--surface-2)]" : "border-[var(--border)]"
            }`}
          >
            <input
              type="radio"
              name="role-pro"
              value={r.valeur}
              checked={role === r.valeur}
              onChange={() => setRole(r.valeur)}
              className="mt-1"
            />
            <span>
              <span className="block font-medium">{r.libelle}</span>
              <span className="block text-xs text-[var(--muted)]">{r.aide}</span>
            </span>
          </label>
        ))}
      </fieldset>

      {message && <p className="text-sm text-[var(--danger)]">{message}</p>}
      {succes && <p className="text-sm text-[var(--success)]">{succes}</p>}
    </Carte>
  );
}
