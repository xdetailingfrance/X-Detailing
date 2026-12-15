import { Inter } from "next/font/google";
import type { ReactNode } from "react";
import { ENTREPRISE } from "@/lib/entreprise";
import { telephoneLisible } from "@/lib/vitrine";
import EnTete, { type PageVitrine } from "./EnTete";
import PiedDePage from "./PiedDePage";
import "./vitrine.css";

// Repli de SF Pro Display hors des appareils Apple.
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });

/**
 * Cadre commun des pages publiques : en-tête, contenu, pied de page.
 *
 * `appel` est transmis au pied de page (voir PiedDePage).
 */
export default function Vitrine({
  page,
  appel,
  className,
  children,
}: {
  page: PageVitrine;
  appel?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={`vitrine ${inter.variable}${className ? ` ${className}` : ""}`}>
      <EnTete
        page={page}
        telephone={ENTREPRISE.telephone.replace(/\s/g, "")}
        telephoneLisible={telephoneLisible(ENTREPRISE.telephone)}
      />
      <main>{children}</main>
      <PiedDePage appel={appel} />
    </div>
  );
}
