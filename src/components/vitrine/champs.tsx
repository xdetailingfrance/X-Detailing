import type { CSSProperties, ReactNode } from "react";

/* Les champs de formulaire de la vitrine, tels que la maquette les dessine. */

export const CHAMP: CSSProperties = {
  height: "52px",
  padding: "0 16px",
  borderRadius: "14px",
  border: "1px solid rgba(11,9,18,.14)",
  background: "#fff",
  font: "inherit",
  fontSize: "16px",
  color: "#0B0912",
  width: "100%",
  minWidth: 0,
};

export const ZONE_TEXTE: CSSProperties = {
  ...CHAMP,
  height: "auto",
  padding: "14px 16px",
  resize: "vertical",
};

export const BOUTON_ENVOI: CSSProperties = {
  gridColumn: "1 / -1",
  height: "56px",
  border: 0,
  borderRadius: "999px",
  background: "#7C3AED",
  color: "#fff",
  font: "inherit",
  fontWeight: 600,
  fontSize: "17px",
  cursor: "pointer",
};

export const GRILLE_FORMULAIRE: CSSProperties = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
  gap: "16px",
};

/** Un champ et son libellé. `large` l'étend sur toute la largeur du formulaire. */
export function Champ({
  libelle,
  pour,
  large,
  children,
}: {
  libelle: ReactNode;
  pour: string;
  large?: boolean;
  children: ReactNode;
}) {
  return (
    <div style={{ gridColumn: large ? "1 / -1" : undefined, display: "flex", flexDirection: "column", gap: "8px" }}>
      <label htmlFor={pour} style={{ fontSize: "14px", fontWeight: 600 }}>
        {libelle}
      </label>
      {children}
    </div>
  );
}

export const FACULTATIF = <span style={{ color: "#5E5870", fontWeight: 400 }}>(facultatif)</span>;

/** Le carton blanc qui porte un formulaire. */
export function CartonFormulaire({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <div
      id={id}
      className="rv"
      style={{
        borderRadius: "30px",
        border: "1px solid rgba(11,9,18,.08)",
        background: "#fff",
        boxShadow: "0 40px 100px -50px rgba(91,33,182,.4)",
        padding: "clamp(24px,4vw,44px)",
        display: "flex",
        flexDirection: "column",
        gap: "24px",
        scrollMarginTop: "96px",
      }}
    >
      {children}
    </div>
  );
}

export function EnTeteFormulaire({ titre, texte }: { titre: string; texte: string }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
      <h2 style={{ margin: 0, fontWeight: 700, fontSize: "30px", letterSpacing: "-.03em" }}>{titre}</h2>
      <p style={{ margin: 0, fontSize: "15px", lineHeight: 1.55, color: "#4A4458" }}>{texte}</p>
    </div>
  );
}

/** Ce qui remplace le formulaire une fois la demande partie. */
export function Confirmation({ titre, texte }: { titre: string; texte: string }) {
  return (
    <div role="status" style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
      <strong style={{ fontSize: "22px", letterSpacing: "-.02em" }}>{titre}</strong>
      <p style={{ margin: 0, fontSize: "16px", lineHeight: 1.6, color: "#4A4458" }}>{texte}</p>
    </div>
  );
}

export function Erreur({ children }: { children: ReactNode }) {
  return (
    <p role="alert" style={{ gridColumn: "1 / -1", margin: 0, fontSize: "15px", color: "#B42318" }}>
      {children}
    </p>
  );
}
