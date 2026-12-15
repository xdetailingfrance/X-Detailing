import type { Metadata } from "next";
import DonneesStructurees from "@/components/accueil/DonneesStructurees";
import ExperiencePrestations from "@/components/accueil/ExperiencePrestations";
import Vitrine from "@/components/vitrine/Vitrine";
import Faq from "@/components/vitrine/Faq";
import { ACOMPTE, GRATUIT_JUSQUA, depart, questionsAccueil } from "@/components/vitrine/questions";
import { Surtitre, TITRE_SECTION } from "@/components/vitrine/ui";
import AppelFinal from "@/components/vitrine/accueil/AppelFinal";
import Avis from "@/components/vitrine/accueil/Avis";
import BlocSeo from "@/components/vitrine/accueil/BlocSeo";
import Fonctionnement from "@/components/vitrine/accueil/Fonctionnement";
import Hero from "@/components/vitrine/accueil/Hero";
import Offre from "@/components/vitrine/accueil/Offre";
import Realisations from "@/components/vitrine/accueil/Realisations";
import Villes from "@/components/vitrine/accueil/Villes";
import Zone from "@/components/vitrine/accueil/Zone";
import { offreDeNoel, optionsPubliques, prestationsPubliques } from "@/lib/prestationsPubliques";
import { paiementEnLigneActif } from "@/lib/paiement";
import { DISTANCE_MAX_TARIFEE } from "@/lib/deplacement";
import { NOTE_GOOGLE } from "@/lib/vitrine";
// Le parcours de réservation garde ses propres feuilles de style.
import "@/components/accueil/accueil.css";
import "@/components/accueil/voiture/voiture.css";
import "@/components/accueil/parcours.css";

// Prix des formules et promotions modifiables dans le back-office : page
// régénérée régulièrement plutôt qu'à chaque visite (chargement léger).
export const revalidate = 300;

/*
 * Titre et description citent le premier prix de la grille : ils sont donc
 * calculés, pas écrits. Un titre « dès 109 € » au-dessus d'une grille qui
 * commence à 119 € serait la première chose qu'un visiteur lirait de faux.
 */
export async function generateMetadata(): Promise<Metadata> {
  const prestations = await prestationsPubliques();
  const des = prestations[0] ? ` dès ${depart(prestations[0])}` : "";
  const prix = prestations
    .slice(0, 2)
    .map((p) => `${p.titre} dès ${depart(p)}`)
    .join(", ");
  const titre = `Lavage auto à domicile Bordeaux | X Detailing${des}`;
  const description = `Lavage et nettoyage de voiture à domicile à Bordeaux et ${DISTANCE_MAX_TARIFEE} km autour.${prix ? ` ${prix}.` : ""} Noté ${NOTE_GOOGLE.note.replace(",0", "")}/5 sur Google. Réservez en ligne.`;
  const image = { url: "/images/camion-atelier-x-detailing.webp", width: 1206, height: 1610, alt: "Camion-atelier X Detailing" };
  return {
    title: titre,
    description,
    // Canonique auto-référente : le site répond sur plusieurs hôtes (domaine
    // apex, www, domaine Vercel) et sans elle les moteurs peuvent indexer
    // l'un ou l'autre, diluant le peu d'autorité d'un site récent.
    alternates: { canonical: "/" },
    openGraph: {
      type: "website",
      locale: "fr_FR",
      siteName: "X Detailing",
      title: titre,
      description,
      url: "/",
      images: [image],
    },
    twitter: { card: "summary_large_image", title: titre, description, images: [image.url] },
  };
}

export default async function Accueil() {
  const [prestations, options, offre] = await Promise.all([
    prestationsPubliques(),
    optionsPubliques(),
    offreDeNoel(),
  ]);
  const questions = questionsAccueil(prestations, offre);
  const prixDepart = prestations[0] ? Math.min(...prestations[0].tarifs.map((t) => t.prixPlein)) : null;

  return (
    <Vitrine
      page="accueil"
      className="site-clair"
      appel={
        <AppelFinal
          href="#formules"
          titre={
            <>
              Réservez votre lavage auto
              <br />
              <span className="shine">à domicile à Bordeaux</span>
            </>
          }
        />
      }
    >
      <DonneesStructurees prestations={prestations} questions={questions} />

      <Hero offre={offre} prixDepart={prixDepart} />
      <Villes />
      <Fonctionnement promotion={offre?.mention ?? null} />
      {offre && <Offre offre={offre} />}

      <section id="formules" style={{ padding: "80px clamp(20px,4vw,48px)", scrollMarginTop: "80px" }}>
        <div style={{ maxWidth: "1240px", margin: "0 auto", display: "flex", flexDirection: "column", gap: "48px" }}>
          <div
            className="rv"
            style={{ display: "flex", flexWrap: "wrap", gap: "24px", justifyContent: "space-between", alignItems: "flex-end" }}
          >
            <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
              <Surtitre>TARIFS</Surtitre>
              <h2 style={TITRE_SECTION}>
                Prix du lavage auto
                <br />à domicile à Bordeaux
              </h2>
            </div>
            <p style={{ margin: 0, maxWidth: "400px", fontSize: "17px", lineHeight: 1.55, color: "#4A4458" }}>
              Nos tarifs de nettoyage voiture varient selon le gabarit, de la citadine au SUV. Acompte de {ACOMPTE} en
              ligne, solde sur place, déplacement offert jusqu&apos;à {GRATUIT_JUSQUA} km.
            </p>
          </div>
          <ExperiencePrestations prestations={prestations} options={options} paiementEnLigne={paiementEnLigneActif()} />
        </div>
      </section>

      <Realisations />
      <Avis />
      <BlocSeo />
      <Zone />

      <section id="faq" style={{ padding: "80px clamp(20px,4vw,48px)", scrollMarginTop: "80px" }}>
        <div style={{ maxWidth: "900px", margin: "0 auto", display: "flex", flexDirection: "column", gap: "36px" }}>
          <div
            className="rv"
            style={{ display: "flex", flexDirection: "column", gap: "14px", alignItems: "center", textAlign: "center" }}
          >
            <Surtitre>FAQ</Surtitre>
            <h2 style={{ ...TITRE_SECTION, fontSize: "clamp(32px,4.2vw,50px)" }}>
              Questions fréquentes sur le lavage auto à domicile
            </h2>
          </div>
          <Faq questions={questions} />
        </div>
      </section>
    </Vitrine>
  );
}
