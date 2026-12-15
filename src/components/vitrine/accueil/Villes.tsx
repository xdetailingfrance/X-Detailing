import { VILLES } from "@/lib/vitrine";

/**
 * Bandeau défilant des communes desservies.
 *
 * La liste est posée deux fois : l'animation la décale d'exactement la
 * moitié de sa largeur, et la seconde copie prend la place de la première
 * sans raccord visible. La copie est masquée aux lecteurs d'écran.
 */
export default function Villes() {
  return (
    <div
      aria-label="Villes où nous intervenons pour le lavage auto à domicile"
      style={{
        borderTop: "1px solid rgba(11,9,18,.07)",
        borderBottom: "1px solid rgba(11,9,18,.07)",
        padding: "18px 0",
        overflow: "hidden",
        background: "#FAFAFC",
      }}
    >
      <div
        className="mq"
        style={{
          display: "flex",
          gap: "44px",
          width: "max-content",
          fontSize: "16px",
          fontWeight: 600,
          letterSpacing: ".08em",
          textTransform: "uppercase",
          color: "#8B85A0",
          whiteSpace: "nowrap",
        }}
      >
        {[0, 1].map((copie) =>
          VILLES.map((ville) => (
            <span
              key={`${copie}-${ville}`}
              aria-hidden={copie === 1 ? true : undefined}
              style={{ display: "flex", alignItems: "center", gap: "44px" }}
            >
              {ville}
              <span style={{ color: "#7C3AED" }}>✕</span>
            </span>
          ))
        )}
      </div>
    </div>
  );
}
