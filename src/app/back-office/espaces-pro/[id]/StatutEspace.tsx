"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LIBELLE_STATUT_ENTREPRISE, type StatutEntreprise } from "@/lib/pro";

/**
 * Ouvrir, suspendre, ou retirer un espace.
 *
 * L'activation prévient la société par e-mail : sans message, elle
 * attendrait sans savoir que son accès est ouvert. Une suspension laisse
 * les factures visibles et ferme seulement la réservation — elle se
 * défait. Le retrait, lui, révoque les accès pour de bon ; c'est pourquoi
 * il annonce d'abord ce qu'il conserve, et fait écrire le nom de la
 * société avant d'agir.
 */
export default function StatutEspace({
  id,
  statut,
  raisonSociale,
  porte,
}: {
  id: string;
  statut: StatutEntreprise;
  raisonSociale: string;
  porte: { rendezVous: number; factures: number; comptes: number; vehicules: number };
}) {
  const router = useRouter();
  const [occupe, setOccupe] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [retraitOuvert, setRetraitOuvert] = useState(false);
  const [confirmation, setConfirmation] = useState("");

  async function retirer() {
    if (occupe || confirmation.trim().toLowerCase() !== raisonSociale.trim().toLowerCase()) return;
    setOccupe(true);
    setMessage(null);
    const reponse = await fetch(`/api/entreprises/${id}`, { method: "DELETE" });
    setOccupe(false);
    if (!reponse.ok) {
      const donnees = await reponse.json().catch(() => null);
      setMessage(donnees?.error ?? "Retrait impossible.");
      return;
    }
    router.push("/back-office/espaces-pro");
    router.refresh();
  }

  async function changer(nouveau: StatutEntreprise) {
    if (occupe) return;
    if (nouveau === "SUSPENDUE" && !window.confirm("Suspendre cet espace ? La société ne pourra plus réserver.")) return;
    setOccupe(true);
    setMessage(null);
    const reponse = await fetch(`/api/entreprises/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ statut: nouveau }),
    });
    setOccupe(false);
    if (!reponse.ok) {
      const donnees = await reponse.json().catch(() => null);
      setMessage(donnees?.error ?? "Changement impossible.");
      return;
    }
    router.refresh();
  }

  const autres = (["EN_ATTENTE", "ACTIVE", "SUSPENDUE"] as StatutEntreprise[]).filter((s) => s !== statut);

  return (
    <div className="flex flex-col gap-2 border-t border-[var(--border)] pt-3">
      <div className="flex flex-wrap gap-2">
        {autres.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => changer(s)}
            disabled={occupe}
            className={`bo-bouton ${s === "ACTIVE" ? "border-[var(--success)]/40 text-[var(--success)]" : ""} ${
              s === "SUSPENDUE" ? "border-[var(--danger)]/40 text-[var(--danger)]" : ""
            }`}
          >
            {s === "ACTIVE" ? "Activer l'espace" : s === "SUSPENDUE" ? "Suspendre" : "Remettre en attente"}
          </button>
        ))}
      </div>
      <p className="text-xs text-[var(--muted)]">
        Actuellement : {LIBELLE_STATUT_ENTREPRISE[statut].toLowerCase()}.
      </p>
      {message && <p className="text-sm text-[var(--danger)]">{message}</p>}

      {retraitOuvert ? (
        <div className="flex flex-col gap-3 rounded-xl border border-[var(--danger)]/40 p-3">
          <p className="text-sm font-medium text-[var(--danger)]">Retirer {raisonSociale} de l&apos;Espace Pro</p>
          <ul className="flex flex-col gap-1 text-xs text-[var(--muted)]">
            <li>
              {porte.comptes} compte{porte.comptes > 1 ? "s" : ""} révoqué{porte.comptes > 1 ? "s" : ""} — plus
              aucune connexion, plus aucune réservation.
            </li>
            <li>
              {porte.factures} facture{porte.factures > 1 ? "s" : ""} et {porte.rendezVous} rendez-vous{" "}
              <strong className="text-[var(--texte)]">conservés</strong> : la comptabilité ne bouge pas.
            </li>
            <li>
              {porte.vehicules} véhicule{porte.vehicules > 1 ? "s" : ""} conservé{porte.vehicules > 1 ? "s" : ""} dans
              l&apos;historique.
            </li>
          </ul>
          <label className="flex flex-col gap-1 text-xs">
            Écrivez « {raisonSociale} » pour confirmer
            <input
              className="bo-champ"
              value={confirmation}
              onChange={(e) => setConfirmation(e.target.value)}
              placeholder={raisonSociale}
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={retirer}
              disabled={occupe || confirmation.trim().toLowerCase() !== raisonSociale.trim().toLowerCase()}
              className="bo-bouton border-[var(--danger)]/40 text-[var(--danger)] disabled:opacity-40"
            >
              {occupe ? "Retrait…" : "Retirer définitivement"}
            </button>
            <button
              type="button"
              onClick={() => {
                setRetraitOuvert(false);
                setConfirmation("");
              }}
              className="bo-bouton"
            >
              Annuler
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setRetraitOuvert(true)}
          className="w-fit text-xs text-[var(--muted)] underline underline-offset-4 transition-colors hover:text-[var(--danger)]"
        >
          Retirer cette société de l&apos;Espace Pro
        </button>
      )}
    </div>
  );
}
