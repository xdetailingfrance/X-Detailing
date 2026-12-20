import type { Metadata } from "next";
import LogoMarque from "@/components/accueil/LogoMarque";

export const metadata: Metadata = { title: "Retour à l'application — X Detailing", robots: { index: false } };

/** Retour de Stripe. N'affirme rien : « Ma licence » relit le compte chez Stripe. */
export default async function RetourStripe({ searchParams }: { searchParams: Promise<{ etat?: string }> }) {
  const expire = (await searchParams).etat === "expire";
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 bg-white px-6 text-center text-[#0c0c11]">
      <LogoMarque className="h-24 w-24" />
      <h1 className="text-xl font-semibold">{expire ? "Ce lien a expiré" : "Inscription Stripe"}</h1>
      <p className="max-w-sm text-sm text-[#44444f]">{expire ? "Rouvrez « Ma licence » pour reprendre où vous en étiez." : "Revenez à « Ma licence » : l'état de votre compte s'y met à jour."}</p>
      <a href="xdetailing://operateur/licence" className="rounded-full bg-[#7b3cff] px-7 py-3.5 text-sm font-semibold text-white">Ouvrir l&apos;application</a>
      <a href="/operateur/licence" className="text-sm text-[#44444f] underline">Continuer sur le site</a>
    </main>
  );
}
