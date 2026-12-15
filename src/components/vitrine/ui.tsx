import type { CSSProperties, ReactNode } from "react";

/** Police à chasse fixe des surtitres et des compteurs. */
export const MONO = "var(--font-geist-mono), ui-monospace, monospace";

/** La petite ligne en capitales au-dessus d'un titre de section. */
export function Surtitre({ children, couleur = "#6D28D9" }: { children: ReactNode; couleur?: string }) {
  return <span style={{ fontFamily: MONO, fontSize: "12px", letterSpacing: ".18em", color: couleur }}>{children}</span>;
}

export function Etoiles({ taille = 14, ecart = "2px" }: { taille?: number; ecart?: string }) {
  return (
    <span style={{ display: "flex", gap: ecart, color: "#F59E0B" }}>
      {[0, 1, 2, 3, 4].map((i) => (
        <svg key={i} width={taille} height={taille} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M12 2l3 6.9 7.5.7-5.7 5 1.7 7.4L12 18.3 5.5 22l1.7-7.4-5.7-5 7.5-.7z" />
        </svg>
      ))}
    </span>
  );
}

export function Coche() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="#7C3AED"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={{ flexShrink: 0, marginTop: "2px" }}
    >
      <path d="M20 6L9 17l-5-5" />
    </svg>
  );
}

export function Fleche() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

/** Le bonnet de l'offre de Noël. */
export function Bonnet({
  largeur,
  hauteur,
  className,
  style,
}: {
  largeur: number;
  hauteur: number;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <svg
      className={className}
      width={largeur}
      height={hauteur}
      viewBox="0 0 64 56"
      aria-hidden="true"
      style={{ flexShrink: 0, ...style }}
    >
      <path d="M8 42 C 12 20, 28 6, 48 8 C 44 16, 44 26, 50 34 L 56 42 Z" fill="#C8102E" />
      <path d="M28 18 C 34 13, 41 10, 46 10" stroke="#E5475E" strokeWidth="3" fill="none" strokeLinecap="round" />
      <rect x="3" y="38" width="56" height="13" rx="6.5" fill="#fff" stroke="#E6E1E8" />
      <circle cx="50" cy="9" r="7" fill="#fff" stroke="#E6E1E8" />
    </svg>
  );
}

export const TITRE_SECTION: CSSProperties = {
  margin: 0,
  fontWeight: 700,
  fontSize: "clamp(32px,4.2vw,56px)",
  lineHeight: 1.04,
  letterSpacing: "-.04em",
};
