"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LIBELLE_ETAT_PROMOTION, type EtatPromotion } from "@/lib/promotions";

type Ligne = {
  id: string;
  nom: string;
  mention: string;
  formule: string;
  valeur: number;
  type: "POURCENT" | "MONTANT";
  debut: string | null;
  fin: string | null;
  actif: boolean;
  etat: EtatPromotion;
};

const COULEUR: Record<EtatPromotion, string> = {
  EN_COURS: "border-[var(--success)]/40 bg-[var(--success)]/10 text-[var(--success)]",
  PROGRAMMEE: "border-[var(--accent)]/40 bg-[var(--accent)]/10 text-[var(--accent-clair)]",
  EXPIREE: "border-white/10 bg-white/5 text-[var(--muted)]",
  INACTIVE: "border-white/10 bg-white/5 text-[var(--muted)]",
};

const jour = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric" }) : null;

function periode(ligne: Ligne) {
  const d = jour(ligne.debut);
  const f = jour(ligne.fin);
  if (d && f) return `du ${d} au ${f}`;
  if (d) return `à partir du ${d}`;
  if (f) return `jusqu'au ${f}`;
  return "sans date de fin";
}

export default function ListePromotions({ lignes }: { lignes: Ligne[] }) {
  const router = useRouter();
  const [enCours, setEnCours] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  async function agir(id: string, methode: "PATCH" | "DELETE", corps?: Record<string, unknown>) {
    setEnCours(id);
    setErreur(null);
    const res = await fetch(`/api/promotions/${id}`, {
      method: methode,
      ...(corps ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(corps) } : {}),
    });
    setEnCours(null);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setErreur(data.error ?? "Opération impossible.");
      return;
    }
    router.refresh();
  }

  if (lignes.length === 0) {
    return (
      <p className="bo-panneau rounded-2xl p-5 text-sm text-[var(--muted)]">
        Aucune opération enregistrée. Créez-en une ci-dessus : le site se met à jour tout seul.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      {erreur && <p className="text-sm text-[var(--danger)]">{erreur}</p>}
      {lignes.map((l) => (
        <div
          key={l.id}
          className="bo-panneau flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4"
        >
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`rounded-full border px-2 py-0.5 text-[10px] uppercase tracking-wide ${COULEUR[l.etat]}`}>
                {LIBELLE_ETAT_PROMOTION[l.etat]}
              </span>
              <p className="font-medium">{l.nom}</p>
              <span className="rounded-full bg-[var(--accent)] px-2 py-0.5 text-[11px] font-semibold text-white">
                {l.mention}
              </span>
            </div>
            <p className="mt-1 text-xs text-[var(--muted)]">
              {l.formule} · {periode(l)}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              disabled={enCours === l.id}
              onClick={() => agir(l.id, "PATCH", { actif: !l.actif })}
              className="rounded-xl border border-[var(--border)] px-3 py-1.5 text-xs transition hover:border-[var(--accent)]/60 disabled:opacity-50"
            >
              {l.actif ? "Arrêter" : "Réactiver"}
            </button>
            <button
              type="button"
              disabled={enCours === l.id}
              onClick={() => {
                // Les factures déjà émises gardent leur remise : elle y est
                // figée. Supprimer ne réécrit donc pas le passé — mais le
                // dire évite l'hésitation.
                if (confirm(`Supprimer « ${l.nom} » ? Les factures déjà émises gardent la remise appliquée.`)) {
                  agir(l.id, "DELETE");
                }
              }}
              className="rounded-xl border border-[var(--border)] px-3 py-1.5 text-xs text-[var(--muted)] transition hover:border-[var(--danger)]/60 hover:text-[var(--danger)] disabled:opacity-50"
            >
              Supprimer
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
