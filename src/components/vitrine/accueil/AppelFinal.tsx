import Link from "next/link";
import type { ReactNode } from "react";
import { ENTREPRISE } from "@/lib/entreprise";
import { telephoneLisible } from "@/lib/vitrine";

/** Le grand appel à réserver qui ouvre le pied de page de l'accueil. */
export default function AppelFinal({ titre, href }: { titre: ReactNode; href: string }) {
  return (
    <div
      className="rv"
      style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", gap: "26px" }}
    >
      <h2
        style={{ margin: 0, fontWeight: 700, fontSize: "clamp(36px,5.4vw,78px)", lineHeight: 1, letterSpacing: "-.045em" }}
      >
        {titre}
      </h2>
      <div style={{ display: "flex", gap: "14px", flexWrap: "wrap", justifyContent: "center" }}>
        <Link
          className="btn"
          href={href}
          style={{
            height: "58px",
            padding: "0 32px",
            borderRadius: "999px",
            background: "#7C3AED",
            color: "#fff",
            textDecoration: "none",
            display: "flex",
            alignItems: "center",
            fontWeight: 600,
            fontSize: "17px",
          }}
        >
          Réserver maintenant
        </Link>
        <a
          href={`tel:${ENTREPRISE.telephone.replace(/\s/g, "")}`}
          style={{
            height: "58px",
            padding: "0 28px",
            borderRadius: "999px",
            border: "1px solid rgba(11,9,18,.14)",
            background: "#fff",
            color: "#0B0912",
            textDecoration: "none",
            display: "flex",
            alignItems: "center",
            fontSize: "17px",
            fontWeight: 500,
          }}
        >
          {telephoneLisible(ENTREPRISE.telephone)}
        </a>
      </div>
    </div>
  );
}
