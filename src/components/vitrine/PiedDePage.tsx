import Link from "next/link";
import type { ReactNode } from "react";
import { ENTREPRISE } from "@/lib/entreprise";
import { telephoneLisible } from "@/lib/vitrine";
import { DISTANCE_MAX_TARIFEE } from "@/lib/deplacement";
import { MONO } from "./ui";

const LIEN = { color: "#1F1A2E", textDecoration: "none" } as const;

function Colonne({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
      <span style={{ fontFamily: MONO, fontSize: "11px", letterSpacing: ".16em", color: "#5E5870" }}>{titre}</span>
      {children}
    </div>
  );
}

/*
 * Mentions légales : le seul endroit du site où le siège est écrit. Elles
 * sont lues dans l'identité légale de l'entreprise, jamais recopiées —
 * une facture et un pied de page qui divergent font une mention fausse.
 */
function Mentions() {
  const { adresse } = ENTREPRISE;
  const siren = ENTREPRISE.siren.replace(/(\d{3})(?=\d)/g, "$1 ");
  return (
    <>
      © {new Date().getFullYear()} X Detailing — {ENTREPRISE.sigle}{ENTREPRISE.capital ? ` au capital de ${ENTREPRISE.capital}` : ""} ·
      Siège social : {adresse.ligne}, {adresse.codePostal} {adresse.ville} · SIREN {siren}
    </>
  );
}

/**
 * Pied de page des pages publiques.
 *
 * `appel` est le grand bloc d'invitation à réserver qui le précède sur
 * l'accueil ; les autres pages portent le leur dans leur contenu.
 */
export default function PiedDePage({ appel }: { appel?: ReactNode }) {
  const tel = ENTREPRISE.telephone.replace(/\s/g, "");
  const lisible = telephoneLisible(ENTREPRISE.telephone);

  const colonnes = (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
        gap: "32px",
        fontSize: "15px",
        lineHeight: 1.8,
        ...(appel ? { paddingTop: "40px", borderTop: "1px solid rgba(11,9,18,.08)" } : {}),
      }}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
        <strong style={{ fontSize: "14px", letterSpacing: ".12em" }}>X DETAILING</strong>
        <span style={{ color: "#4A4458" }}>
          Lavage auto et detailing à domicile à Bordeaux, Mérignac, Pessac, Talence et {DISTANCE_MAX_TARIFEE} km
          autour.
        </span>
      </div>
      <Colonne titre="SERVICES">
        <Link href="/tarifs" style={LIEN}>
          Tarifs lavage auto
        </Link>
        <Link href="/pro" style={LIEN}>
          Lavage de flotte professionnelle
        </Link>
        <Link href="/lavage-auto-domicile-merignac" style={LIEN}>
          Lavage auto à Mérignac
        </Link>
        <Link href="/#zone" style={LIEN}>
          Zone d&apos;intervention
        </Link>
        <Link href="/#faq" style={LIEN}>
          Questions fréquentes
        </Link>
      </Colonne>
      <Colonne titre="CONTACT">
        <a href={`tel:${tel}`} style={LIEN}>
          {lisible}
        </a>
        {ENTREPRISE.email && (
          <a href={`mailto:${ENTREPRISE.email}`} style={LIEN}>
            {ENTREPRISE.email}
          </a>
        )}
        <a href={`https://wa.me/${ENTREPRISE.whatsapp}`} target="_blank" rel="noopener noreferrer" style={LIEN}>
          WhatsApp
        </a>
        <Link href="/contact" style={LIEN}>
          Nous contacter
        </Link>
      </Colonne>
      <Colonne titre="INFORMATIONS">
        <Link href="/login" style={LIEN}>
          Espace pro
        </Link>
        <Link href="/conditions-generales" style={LIEN}>
          Conditions générales
        </Link>
        <Link href="/confidentialite" style={LIEN}>
          Confidentialité
        </Link>
      </Colonne>
    </div>
  );

  if (!appel) {
    return (
      <footer
        style={{
          padding: "64px clamp(20px,4vw,48px) 36px",
          borderTop: "1px solid rgba(11,9,18,.07)",
          background: "#FAFAFC",
        }}
      >
        <div style={{ maxWidth: "1240px", margin: "0 auto", display: "flex", flexDirection: "column", gap: "40px" }}>
          {colonnes}
          <p
            style={{
              margin: 0,
              paddingTop: "24px",
              borderTop: "1px solid rgba(11,9,18,.08)",
              fontSize: "12px",
              lineHeight: 1.7,
              color: "#5E5870",
            }}
          >
            <Mentions />
          </p>
        </div>
      </footer>
    );
  }

  return (
    <footer
      style={{
        position: "relative",
        padding: "100px clamp(20px,4vw,48px) 40px",
        borderTop: "1px solid rgba(11,9,18,.06)",
        background: "radial-gradient(ellipse at 50% 0%, rgba(196,181,253,.38), transparent 60%)",
      }}
    >
      <div style={{ maxWidth: "1240px", margin: "0 auto", display: "flex", flexDirection: "column", gap: "64px" }}>
        {appel}
        {colonnes}
        <div
          aria-hidden="true"
          style={{
            fontWeight: 800,
            fontSize: "clamp(56px,14vw,204px)",
            lineHeight: 0.85,
            letterSpacing: "-.06em",
            textAlign: "center",
            color: "transparent",
            WebkitTextStroke: "1.5px rgba(124,58,237,.3)",
            whiteSpace: "nowrap",
          }}
        >
          X DETAILING
        </div>
        <p style={{ margin: 0, fontSize: "12px", lineHeight: 1.7, color: "#5E5870", textAlign: "center" }}>
          <Mentions />
        </p>
      </div>
    </footer>
  );
}
