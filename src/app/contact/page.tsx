import type { Metadata } from "next";
import type { ReactNode } from "react";
import Vitrine from "@/components/vitrine/Vitrine";
import { BOUTON_PLEIN, HeroPage, LienWhatsApp, partage } from "@/components/vitrine/blocs";
import { CartonFormulaire, EnTeteFormulaire } from "@/components/vitrine/champs";
import { Etoiles } from "@/components/vitrine/ui";
import { DISTANCE_MAX_TARIFEE, TRANCHES_DEPLACEMENT } from "@/lib/deplacement";
import { ENTREPRISE } from "@/lib/entreprise";
import { prestationsPubliques } from "@/lib/prestationsPubliques";
import { NOTE_GOOGLE, VILLES, telephoneLisible } from "@/lib/vitrine";
import FormulaireContact from "./FormulaireContact";

/*
 * Page contact.
 *
 * La maquette y prévoit les horaires : ils ne sont pas communiqués, la ligne
 * n'est donc pas rendue. Aucune adresse non plus — X Detailing se déplace,
 * et son siège n'est pas un lieu d'accueil.
 */

export const revalidate = 300;

export const metadata: Metadata = partage(
  "Contact | X Detailing, lavage auto à domicile à Bordeaux",
  "Contactez X Detailing pour réserver un lavage auto à domicile à Bordeaux : téléphone, WhatsApp, e-mail ou formulaire de devis.",
  "/contact"
);

const TELEPHONE = telephoneLisible(ENTREPRISE.telephone);
const LIEN_TELEPHONE = `tel:${ENTREPRISE.telephone.replace(/\s/g, "")}`;

function Coordonnee({
  href,
  trace,
  libelle,
  valeur,
  externe,
}: {
  href: string;
  trace: string;
  libelle: string;
  valeur: ReactNode;
  externe?: boolean;
}) {
  return (
    <a
      className="card rv"
      href={href}
      {...(externe ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      style={{
        borderRadius: "22px",
        border: "1px solid rgba(11,9,18,.08)",
        background: "#fff",
        padding: "22px",
        display: "flex",
        gap: "16px",
        alignItems: "center",
        textDecoration: "none",
        color: "#0B0912",
      }}
    >
      <span
        style={{
          width: "48px",
          height: "48px",
          borderRadius: "14px",
          background: "#F5F3FF",
          color: "#6D28D9",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
        }}
      >
        <svg
          width="22"
          height="22"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d={trace} />
        </svg>
      </span>
      <span style={{ display: "flex", flexDirection: "column", gap: "2px", minWidth: 0 }}>
        <span style={{ fontSize: "13px", color: "#5E5870" }}>{libelle}</span>
        <strong style={{ fontSize: "17px", overflowWrap: "anywhere" }}>{valeur}</strong>
      </span>
    </a>
  );
}

export default async function Contact() {
  const prestations = await prestationsPubliques();
  const gratuit = TRANCHES_DEPLACEMENT[0].jusquaKm;

  return (
    <Vitrine page="contact">
      <HeroPage
        ariane="Contact"
        surtitre="CONTACT"
        titre={
          <>
            Contacter X Detailing,
            <br />
            lavage auto à domicile à <span className="shine">Bordeaux</span>
          </>
        }
        texte="Une question, un devis ou une réservation ? Appelez-nous, écrivez-nous sur WhatsApp ou remplissez le formulaire : on revient vers vous rapidement."
        actions={
          <>
            <a className="btn" href={LIEN_TELEPHONE} style={BOUTON_PLEIN}>
              Appeler le {TELEPHONE}
            </a>
            <LienWhatsApp>WhatsApp</LienWhatsApp>
          </>
        }
      />

      <section style={{ padding: "16px clamp(20px,4vw,48px) 96px" }}>
        <div
          style={{
            maxWidth: "1240px",
            margin: "0 auto",
            display: "flex",
            flexWrap: "wrap",
            gap: "40px",
            alignItems: "flex-start",
          }}
        >
          <div style={{ flex: "1 1 360px", minWidth: 0, display: "flex", flexDirection: "column", gap: "14px" }}>
            <Coordonnee
              href={LIEN_TELEPHONE}
              libelle="Téléphone"
              valeur={TELEPHONE}
              trace="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"
            />
            <Coordonnee
              externe
              href={`https://wa.me/${ENTREPRISE.whatsapp}`}
              libelle="WhatsApp"
              valeur="Écrire un message"
              trace="M21 11.5a8.4 8.4 0 0 1-12.4 7.4L3 21l2.1-5.5A8.4 8.4 0 1 1 21 11.5z"
            />
            {ENTREPRISE.email && (
              <Coordonnee
                href={`mailto:${ENTREPRISE.email}`}
                libelle="E-mail"
                valeur={ENTREPRISE.email}
                trace="M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM22 6l-10 7L2 6"
              />
            )}
            <Coordonnee
              externe
              href={ENTREPRISE.ficheGoogle}
              libelle="Fiche Google"
              valeur="Voir la fiche et les avis"
              trace="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0zM12 13a3 3 0 1 0 0-6 3 3 0 0 0 0 6z"
            />
            <div
              className="rv"
              style={{
                borderRadius: "22px",
                background: "#FAFAFC",
                border: "1px solid rgba(11,9,18,.06)",
                padding: "24px",
                display: "flex",
                flexDirection: "column",
                gap: "10px",
              }}
            >
              <strong style={{ fontSize: "17px" }}>Zone d&apos;intervention</strong>
              <span style={{ fontSize: "15px", lineHeight: 1.6, color: "#4A4458" }}>
                Bordeaux et {DISTANCE_MAX_TARIFEE} km autour : {VILLES.slice(1, 11).join(", ")}… Déplacement offert
                jusqu&apos;à {gratuit} km.
              </span>
            </div>
            <div
              className="rv"
              style={{
                display: "flex",
                alignItems: "center",
                gap: "14px",
                padding: "18px 22px",
                borderRadius: "22px",
                border: "1px solid rgba(11,9,18,.08)",
              }}
            >
              <span style={{ fontSize: "28px", fontWeight: 700 }}>{NOTE_GOOGLE.note}</span>
              <Etoiles taille={16} />
              <span style={{ fontSize: "14px", color: "#5E5870" }}>{NOTE_GOOGLE.nombre} avis Google</span>
            </div>
          </div>
          <div style={{ flex: "999 1 520px", minWidth: 0 }}>
            <CartonFormulaire>
              <EnTeteFormulaire
                titre="Demande de réservation ou de devis"
                texte="Réponse rapide par téléphone ou WhatsApp pour fixer votre créneau."
              />
              <FormulaireContact formules={prestations.map((p) => p.titre)} />
            </CartonFormulaire>
          </div>
        </div>
      </section>
    </Vitrine>
  );
}
