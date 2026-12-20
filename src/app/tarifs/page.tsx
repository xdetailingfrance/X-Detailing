import Link from "next/link";
import type { Metadata } from "next";
import Vitrine from "@/components/vitrine/Vitrine";
import Faq, { DonneesFaq } from "@/components/vitrine/Faq";
import {
  AppelPage,
  BandeauOffre,
  BOUTON_PLEIN,
  GrilleFormules,
  HeroPage,
  LienWhatsApp,
  TitreBloc,
  partage,
} from "@/components/vitrine/blocs";
import { ACOMPTE, depart, questionsTarifs } from "@/components/vitrine/questions";
import { libelleTranche, prixTranche } from "@/components/vitrine/accueil/Zone";
import { Fleche } from "@/components/vitrine/ui";
import { DISTANCE_MAX_TARIFEE, TRANCHES_DEPLACEMENT } from "@/lib/deplacement";
import { offreDeNoel, prestationsPubliques } from "@/lib/prestationsPubliques";
import { DELAI_ANNULATION_HEURES } from "@/lib/rendezVous";

// Mêmes prix que l'accueil, donc même rythme de régénération.
export const revalidate = 300;

export async function generateMetadata(): Promise<Metadata> {
  const prestations = await prestationsPubliques();
  const prix = prestations
    .slice(0, 2)
    .map((p) => `${p.titre} dès ${depart(p)}`)
    .join(", ");
  return partage(
    "Tarifs lavage auto à domicile Bordeaux | X Detailing",
    `Prix du lavage et du nettoyage de voiture à domicile à Bordeaux.${prix ? ` ${prix}.` : ""} Déplacement offert jusqu'à ${TRANCHES_DEPLACEMENT[0].jusquaKm} km, acompte de ${ACOMPTE} à la réservation.`,
    "/tarifs"
  );
}

// Ce que la maquette dit de chaque tranche, dans l'ordre du barème.
const PRECISIONS_TRANCHES = [
  "Autour de Bordeaux",
  "Selon l'adresse d'intervention",
  "Jusqu'aux communes les plus éloignées",
];

const REGLES = [
  {
    trace: "M3 10h18M7 15h4M5 5h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z",
    titre: `Acompte de ${ACOMPTE} en ligne`,
    texte: "Bloqué sur votre carte, débité seulement quand un laveur accepte.",
  },
  {
    trace: "M12 8v4l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z",
    titre: "Solde réglé sur place",
    texte: "Une fois la prestation terminée et contrôlée avec vous.",
  },
  {
    trace: "M4 4l16 16M20 4L4 20",
    titre: "Annulation gratuite",
    texte: `Jusqu'à ${DELAI_ANNULATION_HEURES} h avant le rendez-vous.`,
  },
];

export default async function Tarifs() {
  const [prestations, offre] = await Promise.all([prestationsPubliques(), offreDeNoel()]);
  const questions = questionsTarifs(prestations);

  return (
    <Vitrine page="tarifs">
      <DonneesFaq questions={questions} />

      <HeroPage
        ariane="Tarifs"
        surtitre={`TARIFS ${new Date().getFullYear()}`}
        titre={
          <>
            Tarifs du lavage auto
            <br />à domicile à <span className="shine">Bordeaux</span>
          </>
        }
        texte="Prix transparents pour le nettoyage de votre voiture à domicile ou au bureau. Le tarif dépend de la formule et du gabarit du véhicule, de la citadine au SUV."
        actions={
          <>
            <Link className="btn" href="/#formules" style={BOUTON_PLEIN}>
              Réserver un créneau
              <Fleche />
            </Link>
            <LienWhatsApp />
          </>
        }
      />

      <section style={{ padding: "40px clamp(20px,4vw,48px)" }}>
        <div style={{ maxWidth: "1240px", margin: "0 auto", display: "flex", flexDirection: "column", gap: "40px" }}>
          {offre && <BandeauOffre offre={offre} />}
          <TitreBloc surtitre="LES FORMULES" titre="Prix d'un nettoyage voiture à domicile, par formule" />
          <GrilleFormules prestations={prestations} offre={offre} />
          <p style={{ margin: 0, fontSize: "14px", color: "#5E5870" }}>
            Prix TTC. Le gabarit exact (citadine, berline, SUV) est confirmé à la réservation.
          </p>
        </div>
      </section>

      <section style={{ padding: "80px clamp(20px,4vw,48px)", background: "#FAFAFC" }}>
        <div style={{ maxWidth: "1240px", margin: "0 auto", display: "flex", flexDirection: "column", gap: "40px" }}>
          <TitreBloc
            surtitre="DÉPLACEMENT"
            titre="Frais de déplacement autour de Bordeaux"
            texte={`Nous venons laver votre voiture à domicile ou au bureau dans un rayon de ${DISTANCE_MAX_TARIFEE} km autour de Bordeaux.`}
          />
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: "16px" }}>
            {TRANCHES_DEPLACEMENT.map((tranche, i) => {
              const offert = tranche.prix === 0;
              return (
                <div
                  key={tranche.jusquaKm}
                  className="card rv"
                  style={{
                    borderRadius: "22px",
                    border: `1px solid ${offert ? "rgba(124,58,237,.35)" : "rgba(11,9,18,.08)"}`,
                    background: "#fff",
                    padding: "24px",
                    display: "flex",
                    flexDirection: "column",
                    gap: "8px",
                  }}
                >
                  <span
                    style={{
                      fontSize: "30px",
                      fontWeight: 700,
                      letterSpacing: "-.03em",
                      color: offert ? "#6D28D9" : "#0B0912",
                    }}
                  >
                    {prixTranche(tranche.prix)}
                  </span>
                  <strong style={{ fontSize: "17px" }}>{libelleTranche(i)}</strong>
                  {PRECISIONS_TRANCHES[i] && (
                    <span style={{ fontSize: "14px", color: "#5E5870" }}>{PRECISIONS_TRANCHES[i]}</span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <section style={{ padding: "80px clamp(20px,4vw,48px)" }}>
        <div style={{ maxWidth: "1240px", margin: "0 auto", display: "flex", flexDirection: "column", gap: "40px" }}>
          <TitreBloc surtitre="PAIEMENT" titre="Réservation, paiement et annulation" />
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "28px" }}>
            {REGLES.map((regle) => (
              <div key={regle.titre} className="rv" style={{ display: "flex", gap: "16px", alignItems: "flex-start" }}>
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
                    <path d={regle.trace} />
                  </svg>
                </span>
                <span style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                  <strong style={{ fontSize: "17px" }}>{regle.titre}</strong>
                  <span style={{ fontSize: "15px", lineHeight: 1.5, color: "#4A4458" }}>{regle.texte}</span>
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section style={{ padding: "40px clamp(20px,4vw,48px) 80px" }}>
        <div style={{ maxWidth: "900px", margin: "0 auto", display: "flex", flexDirection: "column", gap: "36px" }}>
          <TitreBloc surtitre="FAQ TARIFS" titre="Questions sur les prix du lavage auto" />
          <Faq questions={questions} />
        </div>
      </section>

      <AppelPage
        titre="Prêt à réserver votre lavage auto ?"
        texte="Choisissez votre formule, on s'occupe du reste. Votre voiture est nettoyée chez vous ou au bureau."
      />
    </Vitrine>
  );
}
