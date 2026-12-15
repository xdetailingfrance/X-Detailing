"use client";

import Link from "next/link";
import { useState } from "react";
import LogoMarque from "@/components/accueil/LogoMarque";

export type PageVitrine = "accueil" | "tarifs" | "pro" | "contact" | "ville";

type Lien = { href: string; libelle: string; page?: PageVitrine };

/*
 * Sur l'accueil, « Réalisations » et « Avis » sont des ancres de la page ;
 * ailleurs, « Accueil » prend la place d'« Avis » et les ancres deviennent
 * des liens vers l'accueil.
 */
function liens(page: PageVitrine): Lien[] {
  if (page === "accueil") {
    return [
      { href: "/tarifs", libelle: "Tarifs" },
      { href: "#realisations", libelle: "Réalisations" },
      { href: "#avis", libelle: "Avis" },
      { href: "/pro", libelle: "Professionnels" },
      { href: "/contact", libelle: "Contact" },
    ];
  }
  return [
    { href: "/", libelle: "Accueil" },
    { href: "/tarifs", libelle: "Tarifs", page: "tarifs" },
    { href: "/#realisations", libelle: "Réalisations" },
    { href: "/pro", libelle: "Professionnels", page: "pro" },
    { href: "/contact", libelle: "Contact", page: "contact" },
  ];
}

const PASTILLE = {
  height: "44px",
  borderRadius: "999px",
  border: "1px solid rgba(11,9,18,.12)",
  alignItems: "center",
  color: "#0B0912",
  textDecoration: "none",
} as const;

export default function EnTete({
  page,
  telephone,
  telephoneLisible,
}: {
  page: PageVitrine;
  /** Au format international, pour le lien tel:. */
  telephone: string;
  telephoneLisible: string;
}) {
  const [ouvert, setOuvert] = useState(false);
  const navigation = liens(page);
  const reserver = page === "accueil" ? "#formules" : "/#formules";

  return (
    <header
      style={{
        position: "sticky",
        top: 0,
        zIndex: 20,
        backdropFilter: "saturate(180%) blur(18px)",
        WebkitBackdropFilter: "saturate(180%) blur(18px)",
        background: "rgba(255,255,255,.78)",
        borderBottom: "1px solid rgba(11,9,18,.07)",
      }}
    >
      <nav
        aria-label="Navigation principale"
        style={{
          maxWidth: "1240px",
          margin: "0 auto",
          padding: "10px clamp(20px,4vw,48px)",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "16px 24px",
          flexWrap: "wrap",
        }}
      >
        <Link
          href={page === "accueil" ? "#top" : "/"}
          aria-label="X Detailing, accueil"
          style={{ display: "flex", alignItems: "center", gap: "12px", textDecoration: "none", color: "#0B0912" }}
        >
          {/* Le logo officiel, tel quel : la marque ne se redessine pas. */}
          <LogoMarque className="h-12 w-12" priorite />
          <span className="v-nav-nom" style={{ fontWeight: 700, fontSize: "16px", letterSpacing: ".12em" }}>
            X DETAILING
          </span>
        </Link>

        <div
          className="v-nav-liens"
          style={{ gap: "28px", alignItems: "center", flexWrap: "wrap", fontSize: "15px" }}
        >
          {navigation.map((lien) => {
            const actif = lien.page === page;
            return (
              <Link
                key={lien.href}
                href={lien.href}
                aria-current={actif ? "page" : undefined}
                style={{ color: actif ? "#0B0912" : "#4A4458", fontWeight: actif ? 600 : 500, textDecoration: "none" }}
              >
                {lien.libelle}
              </Link>
            );
          })}
        </div>

        <div style={{ display: "flex", gap: "10px", alignItems: "center" }}>
          <a
            href={`tel:${telephone}`}
            aria-label={`Appeler X Detailing au ${telephoneLisible}`}
            style={{ ...PASTILLE, width: "44px", display: "flex", justifyContent: "center" }}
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
              aria-hidden="true"
            >
              <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z" />
            </svg>
          </a>
          <Link
            href="/login"
            className="v-nav-pro"
            style={{ ...PASTILLE, padding: "0 16px", gap: "8px", fontSize: "14px", fontWeight: 500 }}
          >
            <Cadenas />
            Espace pro
          </Link>
          <Link
            className="btn"
            href={reserver}
            style={{
              height: "44px",
              padding: "0 22px",
              borderRadius: "999px",
              background: "#0B0912",
              color: "#fff",
              textDecoration: "none",
              display: "flex",
              alignItems: "center",
              fontWeight: 600,
              fontSize: "15px",
            }}
          >
            Réserver
          </Link>
          <button
            type="button"
            className="v-nav-burger"
            aria-expanded={ouvert}
            aria-controls="menu-vitrine"
            aria-label={ouvert ? "Fermer le menu" : "Ouvrir le menu"}
            onClick={() => setOuvert((o) => !o)}
            style={{ ...PASTILLE, width: "44px", justifyContent: "center", background: "#fff", cursor: "pointer" }}
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              aria-hidden="true"
            >
              {ouvert ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
            </svg>
          </button>
        </div>

        {/* Sous 820 px : les liens de la barre, repliés derrière le bouton. */}
        <div
          id="menu-vitrine"
          className="v-nav-tiroir"
          data-ouvert={ouvert}
          style={{
            flexBasis: "100%",
            flexDirection: "column",
            padding: "8px 0 12px",
            borderTop: "1px solid rgba(11,9,18,.07)",
            fontSize: "17px",
          }}
        >
          {[...navigation, { href: "/login", libelle: "Espace pro" } as Lien].map((lien) => (
            <Link
              key={lien.href}
              href={lien.href}
              onClick={() => setOuvert(false)}
              aria-current={lien.page === page ? "page" : undefined}
              style={{
                padding: "12px 4px",
                color: "#0B0912",
                fontWeight: lien.page === page ? 600 : 500,
                textDecoration: "none",
              }}
            >
              {lien.libelle}
            </Link>
          ))}
        </div>
      </nav>
    </header>
  );
}

function Cadenas() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="4" y="10" width="16" height="11" rx="2" />
      <path d="M8 10V7a4 4 0 0 1 8 0v3" />
    </svg>
  );
}
