import Link from "next/link";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import LogoMarque from "@/components/accueil/LogoMarque";
import "@/components/accueil/accueil.css";
import { ENTREPRISE } from "@/lib/entreprise";

export const metadata: Metadata = {
  title: "Politique de confidentialité — X Detailing",
  description: "Les données utilisées par le site et l'application X Detailing, pourquoi, combien de temps, et vos droits.",
  alternates: { canonical: "/confidentialite" },
};

// À faire suivre quand le texte change.
const EN_VIGUEUR_AU = "20 décembre 2026";

/**
 * Ce que le site et l'application font réellement des données. Apple et Google
 * demandent cette page pour publier l'application : chaque nouvelle donnée
 * collectée ou chaque nouveau prestataire doit y figurer.
 */
const DONNEES = [
  ["Vos coordonnées", "Prénom, nom, téléphone, e-mail et adresse du véhicule : pour réserver, venir chez vous, vous prévenir et vous facturer."],
  ["Votre véhicule", "Type, marque, modèle et parfois plaque d'immatriculation : pour calculer le prix et reconnaître la voiture."],
  ["Les photos du véhicule", "Prises par le laveur avant et après le lavage : elles prouvent l'état du véhicule. Elles ne sont jamais publiées sans votre accord."],
  ["Votre signature", "Au relevé de prise en charge et à la fin du lavage, quand elle vous est demandée."],
  ["Le paiement", "Votre carte est saisie chez Stripe. X Detailing ne voit ni ne garde son numéro, seulement le montant et l'état du paiement."],
  ["Les notifications", "Si vous les acceptez, un identifiant de votre téléphone permet de vous écrire. Vous pouvez les couper à tout moment dans les réglages du téléphone."],
  ["Votre compte", "E-mail et mot de passe, ce dernier étant chiffré : personne ne peut le lire."],
  ["Si vous candidatez comme licencié", "Identité, date de naissance, entreprise, SIRET, adresse et attestation d'assurance : pour étudier votre dossier, établir les factures et vérifier que vous êtes assuré. Votre IBAN est donné à Stripe, jamais à X Detailing."],
  ["La liste d'attente", "Si votre ville n'est pas encore desservie : votre e-mail, la commune et le code postal, pour vous prévenir de l'ouverture et rien d'autre."],
] as const;

const PRESTATAIRES = [
  ["Stripe", "paiement par carte"],
  ["Brevo", "envoi des e-mails et des SMS"],
  ["Vercel et Neon", "hébergement du site, des photos et de la base de données"],
  ["Expo, Apple et Google", "envoi des notifications"],
  ["Base Adresse Nationale et IGN", "recherche de l'adresse et calcul du trajet, sans votre nom"],
  ["Anthropic", "assistant utilisé par l'équipe pour gérer le planning et les dossiers"],
] as const;

export default function Confidentialite() {
  return (
    <div className="site-clair min-h-screen bg-white">
      <header className="flex items-center justify-between px-5 py-4 sm:px-8">
        <Link href="/" aria-label="X Detailing — accueil">
          <LogoMarque className="h-12 w-12" />
        </Link>
        <Link href="/" className="text-sm text-[var(--chrome)]/80 hover:text-[var(--encre)]">
          Retour au site
        </Link>
      </header>
      <main className="mx-auto max-w-3xl px-5 pb-24 pt-8 sm:px-8">
        <h1 className="text-3xl font-semibold tracking-tight text-[var(--encre)]">Politique de confidentialité</h1>
        <p className="mt-2 text-sm text-[var(--chrome)]/70">Site et application X Detailing. En vigueur au {EN_VIGUEUR_AU}.</p>

        <Partie titre="Qui est responsable">
          <p>
            {ENTREPRISE.raisonSociale}, {ENTREPRISE.sigle}, SIREN {ENTREPRISE.siren}. Pour toute question :{" "}
            <a href={`mailto:${ENTREPRISE.email}`} className="underline">{ENTREPRISE.email}</a> ou {ENTREPRISE.telephone}.
          </p>
        </Partie>

        <Partie titre="Ce que nous utilisons, et pourquoi">
          <ul className="space-y-3">
            {DONNEES.map(([nom, usage]) => (
              <li key={nom}>
                <strong>{nom}.</strong> {usage}
              </li>
            ))}
          </ul>
          <p>
            Ces données servent à réaliser la prestation que vous demandez et à respecter nos obligations comptables.
            Les notifications et la liste d&apos;attente reposent sur votre accord.
          </p>
        </Partie>

        <Partie titre="La position">
          <p>
            L&apos;application ne demande pas la position des clients. Celle du laveur est partagée avec vous pendant
            son trajet vers votre adresse, et cesse de l&apos;être à son arrivée. Un laveur peut aussi se déclarer
            disponible : sa position est alors montrée de façon approchée, sans son nom.
          </p>
        </Partie>

        <Partie titre="Avec qui elles sont partagées">
          <p>Avec le laveur qui prend votre demande, membre de l&apos;équipe ou licencié du réseau X Detailing dans votre secteur : avant de l&apos;accepter, il ne voit que la ville, l&apos;heure et la formule. Et avec les prestataires qui font fonctionner le service :</p>
          <ul className="space-y-1.5">
            {PRESTATAIRES.map(([nom, role]) => (
              <li key={nom}>
                <strong>{nom}</strong> : {role}.
              </li>
            ))}
          </ul>
          <p>
            Certains sont établis hors de l&apos;Union européenne, notamment aux États-Unis. Vos données ne sont ni
            vendues, ni utilisées pour de la publicité ciblée, et l&apos;application ne vous suit pas ailleurs.
          </p>
        </Partie>

        <Partie titre="Combien de temps">
          <p>
            Deux ans après votre dernière prestation. Les factures et justificatifs de paiement sont gardés dix ans,
            comme la loi l&apos;impose. L&apos;inscription à la liste d&apos;attente est gardée jusqu&apos;à
            l&apos;ouverture de votre ville, ou jusqu&apos;à votre demande de retrait.
          </p>
        </Partie>

        <Partie titre="Vos droits">
          <p>
            Vous pouvez consulter, corriger, récupérer ou faire effacer vos données, et retirer votre accord, en
            écrivant à {ENTREPRISE.email}. Dans l&apos;application, « Profil » puis « Supprimer mon compte » efface
            votre accès immédiatement. Si notre réponse ne vous convient pas, vous pouvez saisir la CNIL sur cnil.fr.
          </p>
        </Partie>

        <Partie titre="Cookies">
          <p>Le site n&apos;utilise ni publicité ni mesure d&apos;audience. Un cookie garde seulement la connexion de ceux qui ont un compte.</p>
        </Partie>
      </main>
    </div>
  );
}

const Partie = ({ titre, children }: { titre: string; children: ReactNode }) => (
  <section className="mt-9">
    <h2 className="text-lg font-semibold text-[var(--encre)]">{titre}</h2>
    <div className="mt-3 space-y-3 text-[15px] leading-relaxed text-[var(--chrome)]">{children}</div>
  </section>
);
