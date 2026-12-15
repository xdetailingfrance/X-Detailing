/* eslint-disable @next/next/no-img-element -- photo déjà convertie en WebP, servie telle quelle */
import Link from "next/link";
import type { Metadata } from "next";
import Vitrine from "@/components/vitrine/Vitrine";
import Faq, { DonneesFaq, type QuestionReponse } from "@/components/vitrine/Faq";
import { AppelPage, BOUTON_CLAIR, BOUTON_PLEIN, HeroPage, TitreBloc, partage } from "@/components/vitrine/blocs";
import { depart } from "@/components/vitrine/questions";
import { Etoiles } from "@/components/vitrine/ui";
import { prestationsPubliques, type PrestationPublique } from "@/lib/prestationsPubliques";
import { AVIS, prixCourt } from "@/lib/vitrine";

/*
 * Page ville — Mérignac. Modèle des pages communes.
 *
 * Elle est volontairement incomplète : la maquette réserve trois blocs au
 * contenu local (le texte sur la commune, ses quartiers, ses frais de
 * déplacement) que seule la direction peut écrire. Ils ne sont pas rendus
 * tant qu'ils n'existent pas — un texte local inventé serait faux, et un
 * crochet « à compléter » en ligne serait pire.
 */

export const revalidate = 300;

const VILLE = "Mérignac";

export async function generateMetadata(): Promise<Metadata> {
  const prestations = await prestationsPubliques();
  const des = prestations[0] ? ` ${prestations[0].titre} dès ${depart(prestations[0])}.` : "";
  return partage(
    `Lavage auto à domicile ${VILLE} | X Detailing`,
    `Lavage auto à domicile à ${VILLE} : nettoyage intérieur et extérieur de votre voiture chez vous ou au bureau.${des}`,
    "/lavage-auto-domicile-merignac"
  );
}

function questions(prestations: PrestationPublique[]): QuestionReponse[] {
  const interieur = prestations.find((p) => p.packId === "pack-interieur-essentiel");
  const complet = prestations.find((p) => p.packId === "pack-interieur-exterieur");
  const liste: QuestionReponse[] = [
    {
      q: `Intervenez-vous dans tout ${VILLE} ?`,
      r: `Oui, dans tous les quartiers de ${VILLE}, à domicile comme sur votre lieu de travail.`,
    },
  ];
  if (interieur && complet) {
    liste.push({
      q: `Combien coûte un lavage auto à domicile à ${VILLE} ?`,
      r: `Le nettoyage intérieur démarre à ${depart(interieur)} et le lavage intérieur + extérieur à ${depart(complet)}, selon le gabarit.`,
    });
  }
  liste.push({
    q: "Pouvez-vous laver ma voiture au bureau ou en zone d’activité ?",
    r: "Oui : votre voiture est nettoyée pendant que vous travaillez. Les entreprises peuvent aussi ouvrir un espace pro.",
  });
  return liste;
}

// L'avis d'un client de la commune, tel qu'il figure sur la fiche Google.
const AVIS_LOCAL = AVIS.flat().find((a) => a.lieu === VILLE);

export default async function PageMerignac() {
  const prestations = await prestationsPubliques();
  const faq = questions(prestations);

  return (
    <Vitrine page="ville">
      <DonneesFaq questions={faq} />

      <HeroPage
        ariane={VILLE}
        arianeParent={{ href: "/#zone", libelle: "Zone" }}
        surtitre="MÉRIGNAC · 33700"
        titre={
          <>
            Lavage auto à domicile
            <br />à <span className="shine">{VILLE}</span>
          </>
        }
        texte={`Nettoyage intérieur et extérieur de votre voiture à ${VILLE}, à domicile ou sur votre lieu de travail. Notre camion-atelier se déplace dans tous les quartiers, sans que vous ayez à bouger.`}
        actions={
          <>
            <Link className="btn" href="/#formules" style={BOUTON_PLEIN}>
              Réserver à {VILLE}
            </Link>
            <Link href="/tarifs" style={BOUTON_CLAIR}>
              Voir les tarifs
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
                src="/images/nettoyage-interieur-bmw-118d-bordeaux.webp"
                alt={`Nettoyage intérieur d'une BMW à domicile près de ${VILLE}`}
                style={{
                  position: "absolute",
                  inset: 0,
                  width: "100%",
                  height: "100%",
                  objectFit: "cover",
                  objectPosition: "50% 45%",
                }}
              />
            </div>
            {AVIS_LOCAL && (
              <div
                className="float"
                style={{
                  position: "absolute",
                  left: "-24px",
                  bottom: "32px",
                  width: "290px",
                  maxWidth: "calc(100% - 8px)",
                  padding: "18px",
                  borderRadius: "20px",
                  background: "rgba(255,255,255,.92)",
                  backdropFilter: "blur(14px)",
                  WebkitBackdropFilter: "blur(14px)",
                  boxShadow: "0 24px 60px -20px rgba(11,9,18,.3)",
                  display: "flex",
                  flexDirection: "column",
                  gap: "8px",
                }}
              >
                <Etoiles taille={14} />
                <span style={{ fontSize: "14px", lineHeight: 1.5, color: "#1F1A2E" }}>
                  « Mathieu est très professionnel, ponctuel et à l&apos;écoute. Mon véhicule a retrouvé une seconde
                  jeunesse ! »
                </span>
                <strong style={{ fontSize: "13px", color: "#5E5870" }}>
                  {AVIS_LOCAL.auteur} · {VILLE}
                </strong>
              </div>
            )}
          </div>
        }
      />

      <section style={{ padding: "80px clamp(20px,4vw,48px)", background: "#FAFAFC" }}>
        <div style={{ maxWidth: "1240px", margin: "0 auto", display: "flex", flexDirection: "column", gap: "40px" }}>
          <TitreBloc surtitre="TARIFS À MÉRIGNAC" titre={`Nos formules de nettoyage voiture à ${VILLE}`} />
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: "16px" }}>
            {prestations.map((p) => (
              <Link
                key={p.packId}
                className="card rv"
                href="/tarifs"
                style={{
                  borderRadius: "22px",
                  border: "1px solid rgba(11,9,18,.08)",
                  background: "#fff",
                  padding: "24px",
                  display: "flex",
                  flexDirection: "column",
                  gap: "6px",
                  textDecoration: "none",
                  color: "#0B0912",
                }}
              >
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
                <strong style={{ fontSize: "20px", letterSpacing: "-.02em" }}>{p.titre}</strong>
                <span style={{ fontSize: "15px", color: "#4A4458" }}>
                  à partir de{" "}
                  <strong style={{ color: "#0B0912", fontSize: "22px" }}>
                    {prixCourt(Math.min(...p.tarifs.map((t) => t.prixPlein)))}
                  </strong>
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section style={{ padding: "80px clamp(20px,4vw,48px)" }}>
        <div style={{ maxWidth: "900px", margin: "0 auto", display: "flex", flexDirection: "column", gap: "36px" }}>
          <TitreBloc surtitre="FAQ MÉRIGNAC" titre={`Lavage auto à ${VILLE} : vos questions`} />
          <Faq questions={faq} />
        </div>
      </section>

      <AppelPage
        titre={`Réservez votre lavage auto à ${VILLE}`}
        texte={`On vient nettoyer votre voiture chez vous ou au bureau, partout à ${VILLE}.`}
      />
    </Vitrine>
  );
}
