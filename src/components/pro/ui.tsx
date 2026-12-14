import type { ReactNode } from "react";
import { euros, prixHtTtc, LIBELLE_STATUT_PAIEMENT, type StatutPaiementFacture, type Ventilation } from "@/lib/pro";
import { etatSimple, LIBELLE_ETAT } from "@/lib/statutLisible";
import type { StatutRendezVous } from "@/lib/types";

/*
 * Briques visuelles de l'Espace Pro.
 *
 * Mêmes couleurs que le reste de l'application — noir, violet, typographie
 * fine — parce que c'est la même maison. Une seule règle propre au B2B :
 * le HT en gros, le TTC juste en dessous, partout et dans cet ordre. Un
 * professionnel raisonne en HT ; inverser les deux lui fait lire un prix
 * de particulier.
 */

export function Pastille({
  libelle,
  ton = "neutre",
}: {
  libelle: string;
  ton?: "neutre" | "positif" | "attente" | "alerte" | "accent";
}) {
  const couleurs = {
    neutre: "border-[var(--border)] text-[var(--muted)]",
    positif: "border-[var(--success)]/40 text-[var(--success)]",
    attente: "border-[var(--warning)]/40 text-[var(--warning)]",
    alerte: "border-[var(--danger)]/45 text-[var(--danger)]",
    accent: "border-[var(--accent)]/50 text-[var(--accent-clair)]",
  }[ton];
  return (
    <span className={`inline-block rounded-full border px-2 py-0.5 text-[11px] font-medium tracking-wide ${couleurs}`}>
      {libelle}
    </span>
  );
}

/** Le prix d'une prestation : HT en avant, TTC dessous. */
export function Prix({ ventilation, taille = "normal" }: { ventilation: Ventilation; taille?: "normal" | "grand" }) {
  return (
    <span className="inline-flex flex-col leading-tight">
      <span className={`font-semibold tabular-nums ${taille === "grand" ? "text-2xl" : "text-base"}`}>
        {euros(ventilation.ht)} <span className="text-[0.7em] font-normal text-[var(--muted)]">HT</span>
      </span>
      <span className="text-xs tabular-nums text-[var(--muted)]">{euros(ventilation.ttc)} TTC</span>
    </span>
  );
}

export function LignePrix({ ventilation }: { ventilation: Ventilation }) {
  return <span className="tabular-nums">{prixHtTtc(ventilation)}</span>;
}

/** Un bloc d'information, au même grain que le back-office. */
export function Carte({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`bo-panneau rounded-2xl p-4 md:p-5 ${className}`}>{children}</div>;
}

export function Titre({ titre, sousTitre, actions }: { titre: string; sousTitre?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">{titre}</h1>
        {sousTitre && <p className="mt-1 text-sm text-[var(--muted)]">{sousTitre}</p>}
      </div>
      {actions}
    </div>
  );
}

export function Rubrique({ titre, aide, children }: { titre: string; aide?: ReactNode; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--muted)]">{titre}</h2>
        {aide && <p className="text-xs text-[var(--muted)]">{aide}</p>}
      </div>
      {children}
    </section>
  );
}

/**
 * Ce qu'on affiche quand il n'y a rien.
 *
 * Une page vide sans phrase laisse croire à une panne. Elle dit donc ce
 * qu'il manque, et ce qu'il y a à faire.
 */
export function Vide({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-[var(--border)] p-6 text-center text-sm text-[var(--muted)]">
      {children}
    </div>
  );
}

/**
 * L'état d'un rendez-vous, en pastille.
 *
 * Les douze statuts du workflow sont regroupés en quatre comme partout
 * ailleurs : un client n'a pas à savoir que la prestation en est aux
 * « photos après ».
 */
export function EtatRdv({ statut }: { statut: StatutRendezVous }) {
  const etat = etatSimple(statut);
  const ton = (
    {
      EN_ATTENTE: "attente",
      CONFIRME: "accent",
      EN_COURS: "attente",
      TERMINE: "positif",
      ANNULE: "alerte",
    } as const
  )[etat];
  return <Pastille libelle={LIBELLE_ETAT[etat]} ton={ton} />;
}

/** Le règlement d'une facture, en pastille. */
export function EtatPaiement({ statut }: { statut: StatutPaiementFacture }) {
  const ton = (
    {
      A_PAYER: "neutre",
      PARTIEL: "attente",
      EN_RETARD: "alerte",
      PAYEE: "positif",
    } as const
  )[statut];
  return <Pastille libelle={LIBELLE_STATUT_PAIEMENT[statut]} ton={ton} />;
}
