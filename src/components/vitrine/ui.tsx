import type { IconePoint, LigneFormule } from "@/lib/descriptionFormule";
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

const cercle = (cx: number, cy: number, r: number) =>
  `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;

// Un tracé par geste, au trait, sur une grille de 24.
const TRACES_POINTS: Record<IconePoint, string> = {
  coche: "M20 6L9 17l-5-5",
  sans: "M6 6l12 12M18 6L6 18",
  aspiration: `${cercle(7, 18, 3)}M10 18h7a3 3 0 0 0 3-3v-4a2 2 0 0 0-2-2h-4L10 4H6`,
  ouvrant: "M5 20V11l5-7h9v16zM5 11h14M14 15h2",
  shampoing: "M12 2.7l5.7 5.6a8 8 0 1 1-11.3 0z",
  siege: "M8 3h7a2 2 0 0 1 2 2v8H8zM5 13h14v4H5zM7 17v4M17 17v4",
  vitre: "M4 4h16v16H4zM9 8l-2 2M14 8l-6 6",
  eclat:
    "M11 3l1.8 4.9L17.7 9.7l-4.9 1.8L11 16.4l-1.8-4.9L4.3 9.7l4.9-1.8zM18.5 15l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z",
  plus: `${cercle(12, 12, 9)}M12 8v8M8 12h8`,
  mousse: `${cercle(8, 14, 4.5)}${cercle(16.5, 8, 3)}${cercle(17, 17.5, 2)}`,
  eponge:
    "M4 9a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM8 11h.01M12 13h.01M16 11h.01",
  roue: `${cercle(12, 12, 9)}${cercle(12, 12, 3)}M12 3v6M12 15v6M3 12h6M15 12h6`,
  sechage: "M17.7 7.7a2.5 2.5 0 1 1 1.8 4.3H2M9.6 4.6A2 2 0 1 1 11 8H2M12.6 19.4A2 2 0 1 0 14 16H2",
  etoile: "M12 2l3 6.9 7.5.7-5.7 5 1.7 7.4L12 18.3 5.5 22l1.7-7.4-5.7-5 7.5-.7z",
  controle: "M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6zM9 12l2 2 4-4",
};

const PASTILLE: CSSProperties = {
  width: "34px",
  height: "34px",
  borderRadius: "11px",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  flexShrink: 0,
};

function Pictogramme({ icone }: { icone: IconePoint }) {
  const sans = icone === "sans";
  return (
    <span
      aria-hidden="true"
      style={{ ...PASTILLE, background: sans ? "#F3F1F6" : "#F5F3FF", color: sans ? "#7A7488" : "#6D28D9" }}
    >
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d={TRACES_POINTS[icone]} />
      </svg>
    </span>
  );
}

/**
 * Ce que comprend une formule : une phrase d'introduction, des rubriques,
 * un geste par ligne avec son pictogramme, et ce qui n'est pas compris en
 * gris. Partagé par les cartes de l'accueil et celles des tarifs.
 */
export function LignesFormule({ lignes }: { lignes: LigneFormule[] }) {
  return (
    <ul
      style={{
        margin: 0,
        padding: 0,
        listStyle: "none",
        display: "flex",
        flexDirection: "column",
        gap: "10px",
        flexGrow: 1,
      }}
    >
      {lignes.map((ligne, i) => {
        const cle = `${i}-${ligne.texte}`;
        if (ligne.type === "texte") {
          return (
            <li key={cle} style={{ fontSize: "15px", lineHeight: 1.5, color: "#4A4458", paddingBottom: "4px" }}>
              {ligne.texte}
            </li>
          );
        }
        if (ligne.type === "titre") {
          return (
            <li
              key={cle}
              style={{
                fontSize: "12px",
                fontWeight: 600,
                letterSpacing: ".1em",
                textTransform: "uppercase",
                color: "#5E5870",
                paddingTop: i === 0 ? 0 : "8px",
              }}
            >
              {ligne.texte}
            </li>
          );
        }
        const sans = ligne.type === "sans";
        return (
          <li
            key={cle}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "12px",
              fontSize: "15px",
              lineHeight: 1.35,
              color: sans ? "#7A7488" : "#1F1A2E",
            }}
          >
            <Pictogramme icone={sans ? "sans" : ligne.icone} />
            {ligne.texte}
          </li>
        );
      })}
    </ul>
  );
}
