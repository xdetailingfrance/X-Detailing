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
 * défait. Le retrait révoque les accès et garde les pièces comptables ;
 * l'effacement ne garde rien, et n'est donc proposé que lorsqu'il n'y a
 * rien à garder. Les deux annoncent leur portée avant d'agir, et font
 * écrire le nom de la société.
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
  porte: { rendezVous: number; factures: number; comptes: number; vehicules: number; effacable: boolean };
}) {
  const router = useRouter();
  const [occupe, setOccupe] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [retraitOuvert, setRetraitOuvert] = useState(false);
  const [confirmation, setConfirmation] = useState("");

  // Aucune pièce comptable à conserver : l'effacement est alors une vraie
  // option, et le SIRET redevient libre pour une nouvelle demande. Des
  // rendez-vous peuvent exister — ils partiront avec elle, et on le dit.
  const rienAConserver = porte.effacable;

  async function retirer(definitif: boolean) {
    if (occupe || confirmation.trim().toLowerCase() !== raisonSociale.trim().toLowerCase()) return;
    setOccupe(true);
    setMessage(null);
    const reponse = await fetch(`/api/entreprises/${id}${definitif ? "?definitif=1" : ""}`, { method: "DELETE" });
    setOccupe(false);
    if (!reponse.ok) {
      const donnees = await reponse.json().catch(() => null);
      setMessage(donnees?.error ?? "Opération impossible.");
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
            <li>
              Si elle redemande un espace, sa fiche se rouvrira avec tout son historique — vous n&apos;aurez qu&apos;à
              l&apos;accepter de nouveau.
            </li>
          </ul>
          {rienAConserver && (
            <p className="rounded-lg border border-[var(--border)] p-2 text-xs text-[var(--muted)]">
              Aucune facture, aucun avoir, aucun acompte encaissé : vous pouvez aussi{" "}
              <strong className="text-[var(--texte)]">effacer sa fiche</strong>. Rien n&apos;en restera, pas même
              dans les sociétés retirées, et son SIRET redeviendra libre.
              {porte.rendezVous > 0 && (
                <>
                  {" "}
                  Ses {porte.rendezVous} rendez-vous partiront avec elle.
                </>
              )}
            </p>
          )}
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
              onClick={() => retirer(false)}
              disabled={occupe || confirmation.trim().toLowerCase() !== raisonSociale.trim().toLowerCase()}
              className="bo-bouton border-[var(--danger)]/40 text-[var(--danger)] disabled:opacity-40"
            >
              {occupe ? "En cours…" : "Retirer"}
            </button>
            {rienAConserver && (
              <button
                type="button"
                onClick={() => retirer(true)}
                disabled={occupe || confirmation.trim().toLowerCase() !== raisonSociale.trim().toLowerCase()}
                className="bo-bouton border-[var(--danger)]/40 bg-[var(--danger)]/10 text-[var(--danger)] disabled:opacity-40"
              >
                {occupe ? "En cours…" : "Effacer la fiche"}
              </button>
            )}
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
