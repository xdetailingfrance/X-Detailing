import type { Metadata } from "next";
import LogoMarque from "@/components/accueil/LogoMarque";
import { verifierSolde } from "@/lib/paiement";
import Retour from "./Retour";

export const metadata: Metadata = { title: "Retour à l'application — X Detailing", robots: { index: false } };

/**
 * Où Stripe ramène un client venu de l'application.
 *
 * Cette page n'affirme jamais que le paiement est fait : son adresse se tape à
 * la main. C'est l'application qui le relit auprès du serveur.
 */
export default async function RetourApplication({ searchParams }: { searchParams: Promise<{ etat?: string; rdv?: string; solde?: string }> }) {
  const { etat, rdv, solde } = await searchParams;
  // Présent au retour du solde seulement. Stripe tranche ; s'il ne répond pas,
  // son webhook prend le relais.
  const id = /^[A-Za-z0-9_-]{1,60}$/.test(rdv ?? "") ? rdv : "";
  if (typeof solde === "string") await verifierSolde(solde, id).catch((e) => console.error("Stripe : solde non relu", e));
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 bg-white px-6 text-center text-[#0c0c11]">
      <LogoMarque className="h-24 w-24" />
      <h1 className="text-xl font-semibold">{etat === "reussi" ? "Merci !" : "Paiement interrompu"}</h1>
      <p className="max-w-sm text-sm text-[#44444f]">
        {etat === "reussi"
          ? "Revenez à l'application : tout s'y met à jour."
          : "Revenez à l'application pour reprendre le paiement."}
      </p>
      <Retour lien={`xdetailing://client/${solde === undefined ? "lavage" : "suivi"}/${id}`} />
    </main>
  );
}
