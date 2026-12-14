import Link from "next/link";
import type { Metadata } from "next";
import LogoMarque from "@/components/accueil/LogoMarque";
import DemandeEspacePro from "./DemandeEspacePro";

/*
 * La page publique destinée aux professionnels.
 *
 * Elle s'adresse à des concessions, des loueurs, des flottes — pas à un
 * particulier. Le vocabulaire change donc : volume, prix négociés, un seul
 * interlocuteur, facturation mensuelle. Aucun prix n'est annoncé ici : ils
 * se négocient, et un tarif affiché serait faux pour la moitié des lecteurs.
 */

const DESCRIPTION =
  "Lavage de véhicules pour les professionnels à Bordeaux et dans la métropole : concessions, loueurs, flottes. Prix négociés, réservation en ligne sur nos disponibilités réelles, facturation mensuelle et règlement par virement.";

export const metadata: Metadata = {
  title: "Lavage de flotte pour les professionnels — X Detailing",
  description: DESCRIPTION,
  alternates: { canonical: "/pro" },
  openGraph: {
    type: "website",
    locale: "fr_FR",
    siteName: "X Detailing",
    title: "Lavage de flotte pour les professionnels — X Detailing",
    description: DESCRIPTION,
    url: "/pro",
    images: [{ url: "/marque/logo-1254.webp", width: 1254, height: 1254, alt: "X Detailing" }],
  },
};

const ARGUMENTS = [
  {
    titre: "Vos prix, pas les nôtres",
    texte:
      "Une grille négociée par prestation, figée au contrat. Le prix affiché à la réservation est celui qui sera facturé, au centime.",
  },
  {
    titre: "Un espace à votre nom",
    texte:
      "Vos collaborateurs réservent eux-mêmes sur nos disponibilités réelles. Chaque rendez-vous est attribué à celui qui l'a posé.",
  },
  {
    titre: "Facturation groupée",
    texte:
      "Une facture par prestation, un relevé mensuel récapitulatif, un règlement par virement à échéance. Votre comptable peut avoir son propre accès, limité aux factures.",
  },
  {
    titre: "Le véhicule prêt à l'heure",
    texte:
      "Vous indiquez l'heure à laquelle il doit être disponible — une livraison client, une reprise. Nous calons la prestation dessus.",
  },
];

export default function PagePro() {
  return (
    <main className="min-h-screen bg-[radial-gradient(90%_60%_at_50%_0%,rgba(109,40,217,0.18),transparent_65%)]">
      <div className="mx-auto flex max-w-5xl flex-col gap-16 px-5 py-12 md:py-20">
        <header className="flex flex-col gap-6">
          <div className="flex items-center justify-between gap-4">
            <LogoMarque />
            <Link href="/" className="text-sm text-[var(--muted)] hover:text-[var(--foreground)]">
              Site particuliers →
            </Link>
          </div>
          <div className="flex flex-col gap-4">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[var(--accent-clair)]">
              Professionnels
            </p>
            <h1 className="max-w-2xl text-3xl font-semibold leading-tight tracking-tight text-balance md:text-5xl">
              Vos véhicules lavés sur place, sans que personne ne se déplace.
            </h1>
            <p className="max-w-2xl text-base leading-relaxed text-[var(--muted)] md:text-lg">
              Concessions, loueurs, flottes d&apos;entreprise : nous intervenons sur vos sites, à Bordeaux et dans la
              métropole, avec notre eau et notre matériel. Vos équipes réservent en ligne, vous recevez une facture.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <a
              href="#demande"
              className="rounded-full bg-[var(--accent-2)] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[var(--accent)]"
            >
              Demander un espace Pro
            </a>
            <Link
              href="/login"
              className="rounded-full border border-[var(--border)] px-6 py-3 text-sm font-medium transition-colors hover:border-[var(--accent)]/60"
            >
              J&apos;ai déjà un accès
            </Link>
          </div>
        </header>

        <section className="grid gap-4 sm:grid-cols-2">
          {ARGUMENTS.map((argument) => (
            <div key={argument.titre} className="bo-panneau rounded-2xl p-5">
              <h2 className="text-lg font-medium">{argument.titre}</h2>
              <p className="mt-2 text-sm leading-relaxed text-[var(--muted)]">{argument.texte}</p>
            </div>
          ))}
        </section>

        <section className="flex flex-col gap-4">
          <h2 className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--muted)]">Comment ça marche</h2>
          <ol className="grid gap-4 md:grid-cols-3">
            {[
              ["Nous nous parlons", "Vos volumes, vos sites, vos prestations. Nous posons une grille et un contrat."],
              ["Votre espace s'ouvre", "Vos collaborateurs reçoivent une invitation et choisissent leur mot de passe."],
              ["Vous réservez", "Créneau, plaque, prestation. La facture suit la prestation, pas l'inverse."],
            ].map(([titre, texte], i) => (
              <li key={titre} className="bo-panneau rounded-2xl p-5">
                <span className="text-xs font-semibold tabular-nums text-[var(--accent-clair)]">0{i + 1}</span>
                <h3 className="mt-2 font-medium">{titre}</h3>
                <p className="mt-1 text-sm leading-relaxed text-[var(--muted)]">{texte}</p>
              </li>
            ))}
          </ol>
        </section>

        <section id="demande" className="flex flex-col gap-4 scroll-mt-8">
          <h2 className="text-2xl font-semibold tracking-tight">Demander un espace</h2>
          <p className="max-w-2xl text-sm leading-relaxed text-[var(--muted)]">
            Renseignez votre SIRET : nous reprenons les informations publiques de votre société, vous n&apos;avez rien à
            ressaisir. Nous vous rappelons pour caler la grille et les sites d&apos;intervention.
          </p>
          <DemandeEspacePro />
        </section>

        <footer className="border-t border-[var(--border)] pt-6 text-xs text-[var(--muted)]">
          <p>
            X Detailing — lavage automobile à domicile, Bordeaux et alentours.{" "}
            <Link href="/conditions-generales" className="underline">
              Conditions générales
            </Link>
          </p>
        </footer>
      </div>
    </main>
  );
}
