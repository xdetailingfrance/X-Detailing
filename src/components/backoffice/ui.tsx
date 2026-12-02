import type { ReactNode } from "react";

// Briques visuelles du back-office (thème sombre, accents violets).

export function EnTete({ titre, sousTitre, actions }: { titre: string; sousTitre?: ReactNode; actions?: ReactNode}) {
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

export function Section({ titre, aide, children }: { titre: string; aide?: ReactNode; children: ReactNode }) {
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

export function Panneau({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`bo-panneau rounded-2xl p-4 md:p-5 ${className}`}>{children}</div>;
}

/**
 * Carte statistique.
 *
 * `ton` distingue l'estimation du montant acquis : une estimation lue comme
 * définitive est le genre d'erreur qui se découvre en fin d'exercice.
 *
 * `accent` est réservé au chiffre que la carte met en avant. En mettre
 * plusieurs sur une même rangée annule l'effet : plus rien ne ressort.
 */
export function Stat({
  titre,
  valeur,
  detail,
  ton = "normal",
  href,
}: {
  titre: string;
  valeur: string;
  detail?: string;
  ton?: "normal" | "accent" | "estimation" | "indisponible" | "positif" | "negatif";
  href?: string;
}) {
  const couleurValeur =
    ton === "indisponible"
      ? "text-[var(--muted)] text-lg md:text-lg"
      : ton === "accent"
        ? "text-[var(--accent-clair)]"
        : ton === "positif"
          ? "text-[var(--success)]"
          : ton === "negatif"
            ? "text-[var(--danger)]"
            : "";

  const contenu = (
    <>
      <p className="text-[10px] font-medium uppercase tracking-[0.16em] text-[var(--muted)] md:text-[11px]">
        {titre}
      </p>
      {/* Chiffres tabulaires : sans eux les montants d'une même colonne ne
          s'alignent pas, et une rangée d'indicateurs devient illisible. */}
      <p className={`mt-1.5 text-xl font-semibold tabular-nums leading-tight md:mt-2 md:text-[1.6rem] ${couleurValeur}`}>
        {valeur}
      </p>
      {detail && <p className="mt-1 text-[11px] leading-snug text-[var(--muted)]">{detail}</p>}
      {ton === "estimation" && (
        <span className="mt-2 inline-block rounded-full border border-[var(--warning)]/40 px-2 py-0.5 text-[10px] uppercase tracking-wide text-[var(--warning)]">
          Estimation
        </span>
      )}
    </>
  );
  const classes = `bo-stat rounded-2xl p-3 md:p-4 ${href ? "bo-stat-lien" : ""}`;
  return href ? (
    <a href={href} className={classes}>
      {contenu}
    </a>
  ) : (
    <div className={classes}>{contenu}</div>
  );
}

export const euros = (n: number, decimales = 0) =>
  n.toLocaleString("fr-FR", { style: "currency", currency: "EUR", minimumFractionDigits: decimales, maximumFractionDigits: decimales });

