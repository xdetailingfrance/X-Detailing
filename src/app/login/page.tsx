import Link from "next/link";
import type { Metadata } from "next";
import LogoMarque from "@/components/accueil/LogoMarque";
import FormulaireConnexion from "./FormulaireConnexion";

/*
 * La porte d'entrée : deux colonnes, le formulaire à gauche, le
 * camion-atelier à droite.
 *
 * La page est claire alors que le reste de l'application est sombre : les
 * couleurs sont donc posées ici, en dur, et non tirées des variables du
 * thème.
 *
 * Elle n'a rien à faire dans un index — robots.txt l'écarte déjà, la
 * balise le dit aussi à ceux qui arriveraient par un lien.
 */
export const metadata: Metadata = {
  title: "Connexion espace pro — X Detailing OS",
  robots: { index: false, follow: false },
};

export default function LoginPage() {
  return (
    <main className="flex min-h-screen flex-wrap items-stretch bg-white text-[#0B0912]">
      <div className="flex min-w-0 flex-[1_1_480px] flex-col justify-between gap-10 p-[clamp(28px,5vw,64px)]">
        <Link href="/" className="flex items-center gap-3 self-start">
          <LogoMarque className="h-12 w-12" />
          <span className="text-base font-bold tracking-[0.12em]">
            X DETAILING <span className="text-[#7C3AED]">OS</span>
          </span>
        </Link>

        <div className="mx-auto flex w-full max-w-[420px] flex-col gap-7">
          <div className="login-entree flex flex-col gap-2.5">
            <span className="font-mono text-xs tracking-[0.18em] text-[#6D28D9]">ESPACE PRO</span>
            <h1 className="text-[40px] font-bold leading-[1.05] tracking-[-0.04em]">Connexion à votre espace</h1>
            <p className="text-base text-[#4A4458]">Réservez, suivez vos prestations et retrouvez vos factures.</p>
          </div>

          <FormulaireConnexion />

          <p className="login-entree text-[15px] text-[#4A4458] [animation-delay:.24s]">
            Pas encore d&apos;accès ?{" "}
            <Link href="/pro#demande" className="font-semibold text-[#7C3AED]! underline hover:text-[#5B21B6]!">
              Demander un espace pro
            </Link>
          </p>
        </div>

        <span className="text-[13px] text-[#5E5870]">
          © 2026 X Detailing ·{" "}
          <Link href="/" className="underline">
            Retour au site
          </Link>
        </span>
      </div>

      <div className="relative min-h-[420px] min-w-0 flex-[1_1_480px] overflow-hidden bg-[#EDE9FE]">
        {/* eslint-disable-next-line @next/next/no-img-element -- photo servie telle quelle, déjà en WebP */}
        <img
          src="/images/camion-atelier-x-detailing.webp"
          alt="Camion-atelier X Detailing"
          width={1206}
          height={1610}
          className="absolute inset-0 h-full w-full object-cover object-[50%_62%]"
        />
        <div className="login-flotte absolute bottom-8 left-8 flex max-w-[300px] flex-col gap-1.5 rounded-[20px] bg-white/90 px-5 py-[18px] shadow-[0_24px_60px_-20px_rgba(11,9,18,0.3)] backdrop-blur-[14px]">
          <span className="flex items-center gap-2 font-mono text-[11px] tracking-[0.1em] text-[#5E5870]">
            <span className="login-pouls h-2 w-2 rounded-full bg-[#10B981]" />
            PROCHAINE PRESTATION
          </span>
          <strong className="text-[17px]">Planifiée à l&apos;heure où vous en avez besoin</strong>
        </div>
      </div>
    </main>
  );
}
