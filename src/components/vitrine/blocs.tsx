import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { ENTREPRISE } from "@/lib/entreprise";
import { formatParis } from "@/lib/heure";
import type { PrestationPublique } from "@/lib/prestationsPubliques";
import { prixCourt, telephoneLisible } from "@/lib/vitrine";
import { Unite } from "./Horloge";
import { Bonnet, Coche, Fleche, MONO, Surtitre } from "./ui";

/*
 * Blocs communs aux pages internes : ouverture, bandeau d'offre, grille
 * de formules, appel final. Dessin repris de la maquette de décembre 2026.
 */

export const TITRE_BLOC: CSSProperties = {
  margin: 0,
  fontWeight: 700,
  fontSize: "clamp(30px,3.8vw,50px)",
  lineHeight: 1.05,
  letterSpacing: "-.04em",
};

export const BOUTON_PLEIN: CSSProperties = {
  height: "56px",
  padding: "0 28px",
  borderRadius: "999px",
  background: "#7C3AED",
  color: "#fff",
  textDecoration: "none",
  display: "flex",
  alignItems: "center",
  gap: "10px",
  fontWeight: 600,
  fontSize: "17px",
};

export const BOUTON_CLAIR: CSSProperties = {
  height: "56px",
  padding: "0 26px",
  borderRadius: "999px",
  border: "1px solid rgba(11,9,18,.14)",
  background: "#fff",
  color: "#0B0912",
  textDecoration: "none",
  display: "flex",
  alignItems: "center",
  fontWeight: 500,
  fontSize: "17px",
};

export function LienWhatsApp({ children = "Devis WhatsApp" }: { children?: ReactNode }) {
  return (
    <a href={`https://wa.me/${ENTREPRISE.whatsapp}`} target="_blank" rel="noopener noreferrer" style={BOUTON_CLAIR}>
      {children}
    </a>
  );
}

export function LienTelephone() {
  return (
    <a href={`tel:${ENTREPRISE.telephone.replace(/\s/g, "")}`} style={BOUTON_CLAIR}>
      {telephoneLisible(ENTREPRISE.telephone)}
    </a>
  );
}

/** Ouverture d'une page interne : fil d'Ariane, surtitre, titre, texte, actions. */
export function HeroPage({
  ariane,
  arianeParent,
  surtitre,
  titre,
  texte,
  actions,
  cote,
}: {
  ariane: string;
  /** Maillon intermédiaire du fil d'Ariane, entre l'accueil et la page. */
  arianeParent?: { href: string; libelle: string };
  surtitre: string;
  titre: ReactNode;
  texte: ReactNode;
  actions?: ReactNode;
  /** Colonne de droite, si la page en a une. */
  cote?: ReactNode;
}) {
  return (
    <section style={{ position: "relative", padding: "clamp(40px,6vw,80px) clamp(20px,4vw,48px) 64px" }}>
      <div
        aria-hidden="true"
        style={{
          position: "absolute",
          width: "900px",
          height: "900px",
          right: "-300px",
          top: "-380px",
          borderRadius: "50%",
          background: "radial-gradient(circle, rgba(167,139,250,.3) 0%, rgba(167,139,250,0) 62%)",
        }}
      />
      <div
        aria-hidden="true"
        style={{
          position: "absolute",
          inset: 0,
          backgroundImage:
            "linear-gradient(rgba(11,9,18,.045) 1px, transparent 1px), linear-gradient(90deg, rgba(11,9,18,.045) 1px, transparent 1px)",
          backgroundSize: "64px 64px",
          maskImage: "radial-gradient(ellipse at 60% 20%, #000 15%, transparent 65%)",
          WebkitMaskImage: "radial-gradient(ellipse at 60% 20%, #000 15%, transparent 65%)",
        }}
      />
      <div
        style={{
          position: "relative",
          maxWidth: "1240px",
          margin: "0 auto",
          display: "flex",
          flexWrap: "wrap",
          gap: "48px",
          alignItems: "center",
        }}
      >
        <div style={{ flex: "999 1 520px", minWidth: 0, display: "flex", flexDirection: "column", gap: "24px" }}>
          <nav
            aria-label="Fil d'Ariane"
            className="rise"
            style={{ fontSize: "14px", display: "flex", gap: "8px", flexWrap: "wrap", color: "#5E5870" }}
          >
            <Link href="/" style={{ color: "#5E5870", textDecoration: "none" }}>
              Accueil
            </Link>
            <span aria-hidden="true">/</span>
            {arianeParent && (
              <>
                <Link href={arianeParent.href} style={{ color: "#5E5870", textDecoration: "none" }}>
                  {arianeParent.libelle}
                </Link>
                <span aria-hidden="true">/</span>
              </>
            )}
            <span aria-current="page" style={{ color: "#0B0912" }}>
              {ariane}
            </span>
          </nav>
          <span className="rise">
            <Surtitre>{surtitre}</Surtitre>
          </span>
          <h1
            className="rise d1"
            style={{
              margin: 0,
              fontWeight: 700,
              fontSize: "clamp(38px,5.2vw,72px)",
              lineHeight: 1.02,
              letterSpacing: "-.045em",
            }}
          >
            {titre}
          </h1>
          <p
            className="rise d2"
            style={{ margin: 0, maxWidth: "600px", fontSize: "19px", lineHeight: 1.55, color: "#4A4458" }}
          >
            {texte}
          </p>
          {actions && (
            <div className="rise d3" style={{ display: "flex", gap: "14px", flexWrap: "wrap" }}>
              {actions}
            </div>
          )}
        </div>
        {cote}
      </div>
    </section>
  );
}

/** Titre de section : surtitre, h2, texte éventuel. */
export function TitreBloc({ surtitre, titre, texte }: { surtitre: string; titre: ReactNode; texte?: ReactNode }) {
  return (
    <div className="rv" style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
      <Surtitre>{surtitre}</Surtitre>
      <h2 style={TITRE_BLOC}>{titre}</h2>
      {texte && (
        <p style={{ margin: 0, maxWidth: "560px", fontSize: "17px", lineHeight: 1.6, color: "#4A4458" }}>{texte}</p>
      )}
    </div>
  );
}

/** Bandeau de l'offre de Noël des pages internes, avec son compte à rebours. */
export function BandeauOffre({ offre }: { offre: { mention: string; fin: string } }) {
  const jourDeFin = formatParis(new Date(offre.fin), { day: "numeric", month: "long" });
  const cases = [
    ["d", "Jours"],
    ["h", "Heures"],
    ["m", "Min"],
    ["s", "Sec"],
  ] as const;
  return (
    <div className="rv" style={{ position: "relative", borderRadius: "30px", padding: "2px", overflow: "hidden" }}>
      <div
        aria-hidden="true"
        className="spin"
        style={{
          position: "absolute",
          left: "50%",
          top: "50%",
          width: "2400px",
          height: "2400px",
          margin: "-1200px 0 0 -1200px",
          background:
            "conic-gradient(from 0deg, #F4ECEC 0deg, #F4ECEC 200deg, #C8102E 255deg, #F4ECEC 290deg, #0F7B4A 330deg, #F4ECEC 360deg)",
        }}
      />
      <div
        style={{
          position: "relative",
          borderRadius: "28px",
          background:
            "radial-gradient(ellipse at 0% 0%, #FFE9EC 0%, rgba(255,255,255,0) 55%), radial-gradient(ellipse at 100% 100%, #E3F4EA 0%, #FFFFFF 55%)",
          padding: "28px 32px",
          display: "flex",
          flexWrap: "wrap",
          gap: "24px",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
          <strong style={{ display: "flex", alignItems: "center", gap: "12px", fontSize: "22px", letterSpacing: "-.02em" }}>
            <Bonnet className="hat" largeur={40} hauteur={35} />
            <span>
              Offre de Noël : <span style={{ color: "#C8102E" }}>{offre.mention}</span> sur toutes les formules
            </span>
          </strong>
          <span style={{ fontSize: "15px", color: "#4A4458" }}>
            Remise appliquée automatiquement, jusqu&apos;au {jourDeFin}.
          </span>
        </div>
        <div
          role="timer"
          aria-label="Temps restant avant la fin de l'offre"
          style={{ display: "flex", gap: "10px", flex: "0 1 318px", minWidth: 0 }}
        >
          {cases.map(([unite, libelle]) => (
            <div
              key={unite}
              style={{
                flex: "1 1 0",
                minWidth: 0,
                borderRadius: "16px",
                background: "#fff",
                border: "1px solid rgba(15,123,74,.22)",
                padding: "10px 8px",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: "2px",
              }}
            >
              <span style={{ fontFamily: MONO, fontSize: "26px", fontWeight: 500 }}>
                <Unite fin={offre.fin} unite={unite} />
              </span>
              <span style={{ fontSize: "11px", letterSpacing: ".1em", textTransform: "uppercase", color: "#0F7B4A" }}>
                {libelle}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/**
 * Grille des formules des pages internes : la fourchette de prix par
 * gabarit, ce que la formule comprend, et un lien qui ouvre la réservation
 * de cette formule sur l'accueil.
 *
 * `suffixe` complète le nom dans le titre (« à Mérignac »).
 */
export function GrilleFormules({
  prestations,
  offre,
  niveauTitre = "h3",
}: {
  prestations: PrestationPublique[];
  offre: { mention: string; fin: string } | null;
  niveauTitre?: "h2" | "h3";
}) {
  const Titre = niveauTitre;
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: "18px" }}>
      {prestations.map((p) => {
        const pleins = p.tarifs.map((t) => t.prixPlein);
        const bas = Math.min(...pleins);
        const haut = Math.max(...pleins);
        const remise = Math.min(...p.tarifs.map((t) => t.prix));
        return (
          <article
            key={p.packId}
            className="card rv"
            style={{
              borderRadius: "28px",
              border: `1px solid ${p.vedette ? "rgba(124,58,237,.45)" : "rgba(11,9,18,.08)"}`,
              background: p.vedette ? "radial-gradient(ellipse at 50% 0%, #F1EBFF 0%, #FFFFFF 70%)" : "#FFFFFF",
              padding: "28px",
              display: "flex",
              flexDirection: "column",
              gap: "18px",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: "8px",
                minHeight: "26px",
              }}
            >
              <span
                style={{
                  fontFamily: MONO,
                  fontSize: "12px",
                  letterSpacing: ".08em",
                  color: "#5E5870",
                  textTransform: "uppercase",
                }}
              >
                {p.duree}
              </span>
              {p.vedette && (
                <span
                  style={{
                    fontSize: "12px",
                    fontWeight: 600,
                    color: "#fff",
                    background: "#0B0912",
                    padding: "4px 10px",
                    borderRadius: "999px",
                  }}
                >
                  La plus demandée
                </span>
              )}
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
              {p.surtitre && (
                <span
                  style={{
                    fontSize: "12px",
                    fontWeight: 600,
                    color: "#6D28D9",
                    letterSpacing: ".08em",
                    textTransform: "uppercase",
                  }}
                >
                  {p.surtitre}
                </span>
              )}
              <Titre style={{ margin: 0, fontWeight: 700, fontSize: "25px", letterSpacing: "-.03em" }}>{p.titre}</Titre>
            </div>
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "2px",
                padding: "16px 0",
                borderTop: "1px solid rgba(11,9,18,.08)",
                borderBottom: "1px solid rgba(11,9,18,.08)",
              }}
            >
              <span style={{ fontWeight: 700, fontSize: "32px", letterSpacing: "-.04em" }}>
                {bas === haut ? prixCourt(bas) : `${prixCourt(bas)} – ${prixCourt(haut)}`}
              </span>
              <span style={{ fontSize: "14px", color: "#5E5870" }}>
                selon le gabarit
                {offre && remise < bas && (
                  <>
                    {" · "}
                    <strong style={{ color: "#C8102E" }}>dès {prixCourt(remise)} à Noël</strong>
                  </>
                )}
              </span>
            </div>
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
              {p.points.map((point) => (
                <li
                  key={point}
                  style={{ display: "flex", gap: "10px", fontSize: "15px", lineHeight: 1.45, color: "#1F1A2E" }}
                >
                  <Coche />
                  {point}
                </li>
              ))}
            </ul>
            <Link
              className="btn"
              href={`/?formule=${p.packId}#formules`}
              style={{
                height: "50px",
                borderRadius: "999px",
                background: p.vedette ? "#7C3AED" : "#fff",
                color: p.vedette ? "#fff" : "#0B0912",
                border: `1px solid ${p.vedette ? "#7C3AED" : "rgba(11,9,18,.14)"}`,
                textDecoration: "none",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontWeight: 600,
                fontSize: "15px",
              }}
            >
              Réserver cette formule
            </Link>
          </article>
        );
      })}
    </div>
  );
}

/** Appel à réserver qui clôt une page interne. */
export function AppelPage({ titre, texte }: { titre: string; texte: string }) {
  return (
    <section
      style={{
        padding: "96px clamp(20px,4vw,48px)",
        background: "radial-gradient(ellipse at 50% 100%, rgba(196,181,253,.38), transparent 60%)",
      }}
    >
      <div
        className="rv"
        style={{
          maxWidth: "900px",
          margin: "0 auto",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          textAlign: "center",
          gap: "22px",
        }}
      >
        <h2
          style={{
            margin: 0,
            fontWeight: 700,
            fontSize: "clamp(32px,4.6vw,60px)",
            lineHeight: 1.05,
            letterSpacing: "-.04em",
          }}
        >
          {titre}
        </h2>
        <p style={{ margin: 0, maxWidth: "620px", fontSize: "17px", lineHeight: 1.6, color: "#4A4458" }}>{texte}</p>
        <div style={{ display: "flex", gap: "14px", flexWrap: "wrap", justifyContent: "center" }}>
          <Link className="btn" href="/#formules" style={BOUTON_PLEIN}>
            Réserver maintenant
            <Fleche />
          </Link>
          <LienTelephone />
        </div>
      </div>
    </section>
  );
}

/** Métadonnées Open Graph communes aux pages internes. */
export function partage(titre: string, description: string, url: string) {
  return {
    title: titre,
    description,
    alternates: { canonical: url },
    openGraph: {
      type: "website" as const,
      locale: "fr_FR",
      siteName: "X Detailing",
      title: titre,
      description,
      url,
      images: [
        { url: "/images/camion-atelier-x-detailing.webp", width: 1206, height: 1610, alt: "Camion-atelier X Detailing" },
      ],
    },
  };
}
