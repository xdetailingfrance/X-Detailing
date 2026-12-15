/* eslint-disable @next/next/no-img-element -- photo déjà convertie en WebP, servie telle quelle */
import Link from "next/link";
import type { Metadata } from "next";
import Vitrine from "@/components/vitrine/Vitrine";
import { BOUTON_CLAIR, BOUTON_PLEIN, HeroPage, TitreBloc, partage } from "@/components/vitrine/blocs";
import { CartonFormulaire, EnTeteFormulaire } from "@/components/vitrine/champs";
import { Fleche, MONO } from "@/components/vitrine/ui";
import DemandeEspacePro from "./DemandeEspacePro";

/*
 * La page publique destinée aux professionnels.
 *
 * Elle s'adresse à des concessions, des loueurs, des flottes — pas à un
 * particulier. Le vocabulaire change donc : volume, prix négociés, un seul
 * interlocuteur, facturation mensuelle. Aucun prix n'est annoncé ici : ils
 * se négocient, et un tarif affiché serait faux pour la moitié des lecteurs.
 */

export const metadata: Metadata = partage(
  "Lavage de flotte pro à Bordeaux | X Detailing",
  "Lavage de flotte automobile sur site à Bordeaux pour concessions, loueurs et entreprises : tarifs négociés, espace pro, facturation groupée.",
  "/pro"
);

const PUBLICS = ["Concessions automobiles", "Loueurs de véhicules", "Flottes d'entreprise", "Véhicules de fonction"];

const AVANTAGES = [
  {
    trace: "M9 14l2 2 4-4M7 3h10a2 2 0 0 1 2 2v16l-7-3-7 3V5a2 2 0 0 1 2-2z",
    titre: "Tarifs négociés et figés",
    texte: "Une grille par prestation, fixée au contrat. Le prix affiché à la réservation est celui facturé.",
  },
  {
    trace:
      "M17 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM21 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8",
    titre: "Un espace par collaborateur",
    texte:
      "Chacun réserve sur les disponibilités réelles. Chaque rendez-vous est rattaché à la personne qui l'a pris.",
  },
  {
    trace: "M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9zM14 3v6h6M8 13h8M8 17h5",
    titre: "Facturation groupée",
    texte:
      "Une facture par prestation, un relevé mensuel, règlement par virement à échéance. Accès limité possible pour votre comptable.",
  },
  {
    trace: "M12 6v6l4 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z",
    titre: "Véhicule prêt à l'heure",
    texte: "Indiquez l'heure à laquelle le véhicule doit être prêt : la prestation est planifiée en conséquence.",
  },
];

const ETAPES = [
  [
    "Échange et contrat",
    "Nous faisons le point sur vos volumes, vos sites et vos prestations, puis mettons en place une grille et un contrat.",
  ],
  ["Ouverture de l'espace pro", "Vos collaborateurs reçoivent une invitation et créent leur mot de passe."],
  [
    "Réservation en ligne",
    "Créneau, plaque d'immatriculation et prestation : vos équipes réservent en quelques clics.",
  ],
];

export default function PagePro() {
  return (
    <Vitrine page="pro">
      <HeroPage
        ariane="Professionnels"
        surtitre="ESPACE PROFESSIONNELS"
        titre={
          <>
            Lavage de flotte automobile
            <br />
            pour les <span className="shine">professionnels</span>
          </>
        }
        texte="Vos véhicules lavés sur place à Bordeaux, sans que personne ne se déplace. Concessions, loueurs et flottes d'entreprise : un espace dédié, des tarifs négociés et une facturation groupée."
        actions={
          <>
            <a className="btn" href="#demande" style={BOUTON_PLEIN}>
              Demander un espace pro
              <Fleche />
            </a>
            <Link href="/login" style={BOUTON_CLAIR}>
              J&apos;ai déjà un accès
            </Link>
          </>
        }
        cote={
          <div
            className="rise d2"
            style={{
              flex: "1 1 380px",
              minWidth: 0,
              position: "relative",
              aspectRatio: "4 / 5",
              maxWidth: "460px",
              margin: "0 auto",
              width: "100%",
            }}
          >
            <div
              style={{
                position: "absolute",
                inset: 0,
                borderRadius: "30px",
                overflow: "hidden",
                boxShadow: "0 50px 120px -40px rgba(91,33,182,.5), 0 0 0 1px rgba(11,9,18,.06)",
              }}
            >
              <img
                fetchPriority="high"
                decoding="async"
                loading="eager"
                src="/images/lavage-auto-domicile-bordeaux-volkswagen-tiguan.webp"
                alt="Véhicule d'entreprise nettoyé sur place par X Detailing à Bordeaux"
                style={{
                  position: "absolute",
                  inset: 0,
                  width: "100%",
                  height: "100%",
                  objectFit: "cover",
                  objectPosition: "50% 55%",
                }}
              />
            </div>
            <div
              className="float v-etiquette-droite"
              style={{
                position: "absolute",
                right: "-24px",
                top: "32px",
                padding: "16px 18px",
                borderRadius: "18px",
                background: "rgba(255,255,255,.9)",
                backdropFilter: "blur(14px)",
                WebkitBackdropFilter: "blur(14px)",
                boxShadow: "0 24px 60px -20px rgba(11,9,18,.3)",
                display: "flex",
                flexDirection: "column",
                gap: "4px",
              }}
            >
              <span style={{ fontFamily: MONO, fontSize: "11px", letterSpacing: ".1em", color: "#5E5870" }}>
                RELEVÉ MENSUEL
              </span>
              <strong style={{ fontSize: "18px" }}>1 facture / prestation</strong>
              <span style={{ fontSize: "13px", color: "#6D28D9" }}>Virement à échéance</span>
            </div>
          </div>
        }
      />

      <section style={{ padding: "8px clamp(20px,4vw,48px)" }}>
        <div
          className="rv"
          style={{
            maxWidth: "1240px",
            margin: "0 auto",
            display: "flex",
            flexWrap: "wrap",
            gap: "12px",
            alignItems: "center",
          }}
        >
          <span style={{ fontSize: "15px", color: "#5E5870", marginRight: "8px" }}>Pour :</span>
          {PUBLICS.map((cible) => (
            <span
              key={cible}
              style={{
                padding: "9px 16px",
                borderRadius: "999px",
                background: "#fff",
                border: "1px solid rgba(11,9,18,.1)",
                fontSize: "15px",
                fontWeight: 500,
              }}
            >
              {cible}
            </span>
          ))}
        </div>
      </section>

      <section style={{ padding: "80px clamp(20px,4vw,48px)" }}>
        <div style={{ maxWidth: "1240px", margin: "0 auto", display: "flex", flexDirection: "column", gap: "40px" }}>
          <TitreBloc surtitre="AVANTAGES" titre="Un service de nettoyage pensé pour les flottes" />
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: "16px" }}>
            {AVANTAGES.map((avantage) => (
              <div
                key={avantage.titre}
                className="card rv"
                style={{
                  borderRadius: "26px",
                  border: "1px solid rgba(11,9,18,.08)",
                  background: "#fff",
                  padding: "28px",
                  display: "flex",
                  flexDirection: "column",
                  gap: "14px",
                }}
              >
                <span
                  style={{
                    width: "52px",
                    height: "52px",
                    borderRadius: "16px",
                    background: "#F5F3FF",
                    color: "#6D28D9",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <svg
                    width="24"
                    height="24"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d={avantage.trace} />
                  </svg>
                </span>
                <h3 style={{ margin: 0, fontWeight: 700, fontSize: "21px", letterSpacing: "-.02em" }}>
                  {avantage.titre}
                </h3>
                <p style={{ margin: 0, fontSize: "15px", lineHeight: 1.55, color: "#4A4458" }}>{avantage.texte}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section style={{ padding: "80px clamp(20px,4vw,48px)", background: "#FAFAFC" }}>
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
          <div style={{ flex: "1 1 420px", minWidth: 0, display: "flex", flexDirection: "column", gap: "20px" }}>
            <TitreBloc surtitre="FONCTIONNEMENT" titre="Mise en place en trois étapes" />
            <ol style={{ margin: 0, padding: 0, listStyle: "none" }}>
              {ETAPES.map(([titre, texte], i) => (
                <li
                  key={titre}
                  className="rv"
                  style={{
                    display: "flex",
                    gap: "20px",
                    alignItems: "flex-start",
                    padding: "24px 0",
                    borderTop: "1px solid rgba(11,9,18,.08)",
                  }}
                >
                  <span
                    style={{
                      fontWeight: 700,
                      fontSize: "44px",
                      lineHeight: 1,
                      letterSpacing: "-.05em",
                      background: "linear-gradient(180deg,#7C3AED,rgba(124,58,237,.15))",
                      WebkitBackgroundClip: "text",
                      backgroundClip: "text",
                      color: "transparent",
                      minWidth: "64px",
                    }}
                  >
                    0{i + 1}
                  </span>
                  <span style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                    <h3 style={{ margin: 0, fontWeight: 700, fontSize: "21px", letterSpacing: "-.02em" }}>{titre}</h3>
                    <span style={{ fontSize: "16px", lineHeight: 1.55, color: "#4A4458" }}>{texte}</span>
                  </span>
                </li>
              ))}
            </ol>
          </div>
          <div style={{ flex: "1 1 460px", minWidth: 0 }}>
            <CartonFormulaire id="demande">
              <EnTeteFormulaire
                titre="Demander un espace pro"
                texte="Ce formulaire sert à préparer votre contrat, il ne crée pas d'accès. Le SIRET nous permet de reprendre les informations publiques de votre entreprise."
              />
              <DemandeEspacePro />
            </CartonFormulaire>
          </div>
        </div>
      </section>
    </Vitrine>
  );
}
