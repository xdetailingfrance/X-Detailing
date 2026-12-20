import { DISTANCE_MAX_TARIFEE, TRANCHES_DEPLACEMENT } from "@/lib/deplacement";
import { VILLES } from "@/lib/vitrine";
import VerifierAdresse from "./VerifierAdresse";
import { MONO, Surtitre, TITRE_SECTION } from "../ui";

// Exemples mesurés sur le site, dans l'ordre du barème. La distance est celle
// de la route : seule l'adresse exacte donne le prix.
const PRECISIONS = [
  "Artigues-près-Bordeaux et alentours",
  "Cenon, centre de Bordeaux…",
  "Talence, Pessac, Libourne…",
];

/** « Jusqu'à 10 km », « De 10 à 20 km » : les bornes viennent du barème. */
export function libelleTranche(index: number) {
  const bas = index === 0 ? 0 : TRANCHES_DEPLACEMENT[index - 1].jusquaKm;
  const haut = TRANCHES_DEPLACEMENT[index].jusquaKm;
  return bas === 0 ? `Jusqu'à ${haut} km` : `De ${bas} à ${haut} km`;
}

export function prixTranche(prix: number) {
  return prix === 0 ? "Offert" : `+${prix} €`;
}

/**
 * Communes desservies et frais de déplacement.
 *
 * Les montants et les distances sont lus dans le barème qui sert à la
 * facturation : la page ne peut pas annoncer un forfait que la
 * réservation ne pratique pas.
 */
export default function Zone() {
  return (
    <section id="zone" style={{ padding: "80px clamp(20px,4vw,48px)" }}>
      <div
        style={{
          maxWidth: "1240px",
          margin: "0 auto",
          display: "flex",
          flexWrap: "wrap",
          gap: "56px",
          alignItems: "flex-start",
        }}
      >
        <div
          className="rv"
          style={{ flex: "999 1 440px", minWidth: 0, display: "flex", flexDirection: "column", gap: "24px" }}
        >
          <Surtitre>ZONE D&apos;INTERVENTION</Surtitre>
          <h2 style={TITRE_SECTION}>Lavage voiture à domicile à Bordeaux et {DISTANCE_MAX_TARIFEE} km autour</h2>
          <p style={{ margin: 0, fontSize: "17px", lineHeight: 1.55, color: "#4A4458", maxWidth: "540px" }}>
            Nous intervenons à domicile ou au bureau, à Bordeaux et dans les communes voisines. Entrez votre
            adresse pour connaître le prix du déplacement.
          </p>
          <ul
            aria-label="Communes desservies"
            style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexWrap: "wrap", gap: "8px" }}
          >
            {VILLES.map((ville) => (
              <li
                key={ville}
                style={{
                  padding: "8px 14px",
                  borderRadius: "999px",
                  border: "1px solid rgba(11,9,18,.09)",
                  background: "#FAFAFC",
                  fontSize: "14px",
                  color: "#1F1A2E",
                }}
              >
                {ville}
              </li>
            ))}
          </ul>
          <VerifierAdresse />
        </div>
        <div
          className="rv"
          style={{ flex: "1 1 340px", minWidth: 0, display: "flex", flexDirection: "column", gap: "12px" }}
        >
          <span style={{ fontFamily: MONO, fontSize: "12px", letterSpacing: ".18em", color: "#5E5870" }}>
            FRAIS DE DÉPLACEMENT
          </span>
          {TRANCHES_DEPLACEMENT.map((tranche, i) => {
            const offert = tranche.prix === 0;
            return (
              <div
                key={tranche.jusquaKm}
                className="card"
                style={{
                  borderRadius: "22px",
                  border: `1px solid ${offert ? "rgba(124,58,237,.35)" : "rgba(11,9,18,.08)"}`,
                  background: offert ? "radial-gradient(ellipse at 0% 0%, #F1EBFF, #FFFFFF 70%)" : "#fff",
                  padding: "22px 24px",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: "16px",
                }}
              >
                <span style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                  <strong style={{ fontSize: "18px", letterSpacing: "-.02em" }}>{libelleTranche(i)}</strong>
                  {PRECISIONS[i] && <span style={{ fontSize: "14px", color: "#5E5870" }}>{PRECISIONS[i]}</span>}
                </span>
                <span
                  style={{
                    fontSize: "28px",
                    fontWeight: 700,
                    letterSpacing: "-.03em",
                    ...(offert ? { color: "#6D28D9" } : {}),
                  }}
                >
                  {prixTranche(tranche.prix)}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
