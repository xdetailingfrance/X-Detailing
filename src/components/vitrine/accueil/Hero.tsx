/* eslint-disable @next/next/no-img-element -- photos déjà converties en WebP, servies telles quelles */
import { ENTREPRISE } from "@/lib/entreprise";
import { TRANCHES_DEPLACEMENT } from "@/lib/deplacement";
import { NOTE_GOOGLE, prixCourt } from "@/lib/vitrine";
import { RestantCourt } from "../Horloge";
import { Bonnet, Etoiles, Fleche } from "../ui";

export type OffreEnCours = {
  /** « −10 % » */
  mention: string;
  /** Fin de l'offre, en ISO : le compte à rebours s'y arrête. */
  fin: string;
};

/**
 * Ouverture de l'accueil.
 *
 * `prixDepart` est le tarif plein le plus bas de la première formule, lu
 * dans la grille. La pastille d'offre n'existe que si une offre court.
 */
export default function Hero({ offre, prixDepart }: { offre: OffreEnCours | null; prixDepart: number | null }) {
  return (
    <section id="top" style={{ position: "relative", padding: "clamp(48px,7vw,96px) clamp(20px,4vw,48px) 80px" }}>
      <div aria-hidden="true" style={{ position: "absolute", width: "1000px", height: "1000px", right: "-300px", top: "-360px", borderRadius: "50%", background: "radial-gradient(circle, rgba(167,139,250,.32) 0%, rgba(167,139,250,0) 62%)" }}></div>
      <div aria-hidden="true" style={{ position: "absolute", inset: "0", backgroundImage: "linear-gradient(rgba(11,9,18,.045) 1px, transparent 1px), linear-gradient(90deg, rgba(11,9,18,.045) 1px, transparent 1px)", backgroundSize: "64px 64px", maskImage: "radial-gradient(ellipse at 60% 30%, #000 15%, transparent 68%)", WebkitMaskImage: "radial-gradient(ellipse at 60% 30%, #000 15%, transparent 68%)" }}></div>
      <div style={{ position: "relative", maxWidth: "1240px", margin: "0 auto", display: "flex", flexWrap: "wrap", gap: "56px", alignItems: "center" }}>
        <div style={{ flex: "999 1 520px", minWidth: "0", display: "flex", flexDirection: "column", gap: "26px" }}>
          {offre && (
        <a href="#offre" className="rise" style={{ alignSelf: "flex-start", display: "flex", alignItems: "center", gap: "10px", padding: "6px 16px 6px 10px", borderRadius: "999px", border: "1px solid rgba(200,16,46,.25)", background: "#FFF1F2", textDecoration: "none", color: "#7A0A1C", fontSize: "14px" }}>
              <Bonnet largeur={22} hauteur={19} style={{ transform: "rotate(-14deg)" }} />
              <span style={{ padding: "4px 10px", borderRadius: "999px", background: "#C8102E", color: "#fff", fontWeight: "600", fontFamily: "var(--font-geist-mono), ui-monospace, monospace", fontSize: "12px" }}>{offre.mention}</span>
              <span>
                Offre de Noël · encore{" "}
                <strong style={{ fontFamily: "var(--font-geist-mono), ui-monospace, monospace" }}>
                <RestantCourt fin={offre.fin} />
              </strong>
              </span>
            </a>
      )}
          <h1 className="rise d1" style={{ margin: "0", fontWeight: "700", fontSize: "clamp(42px,6.2vw,86px)", lineHeight: "1", letterSpacing: "-.045em" }}>
            <span className="shine">Lavage auto</span>
            <br />
            à domicile
            <br />
            à Bordeaux
          </h1>
          <p className="rise d2" style={{ margin: "0", maxWidth: "560px", fontSize: "20px", lineHeight: "1.55", color: "#4A4458", letterSpacing: "-.01em" }}>Nettoyage intérieur et extérieur de votre voiture, chez vous ou au bureau. Notre camion-atelier équipé intervient à Bordeaux, Mérignac, Pessac, Talence et dans toute la métropole : votre véhicule comme neuf, sans bouger.</p>
          <div className="rise d3" style={{ display: "flex", gap: "14px", flexWrap: "wrap" }}>
            <a className="btn" href="#formules" style={{ height: "56px", padding: "0 30px", borderRadius: "999px", background: "#7C3AED", color: "#fff", textDecoration: "none", display: "flex", alignItems: "center", gap: "10px", fontWeight: "600", fontSize: "17px" }}>
              Voir les tarifs et réserver
              <Fleche />
            </a>
            <a href={`https://wa.me/${ENTREPRISE.whatsapp}`} target="_blank" rel="noopener noreferrer" style={{ height: "56px", padding: "0 26px", borderRadius: "999px", border: "1px solid rgba(11,9,18,.14)", background: "#fff", color: "#0B0912", textDecoration: "none", display: "flex", alignItems: "center", gap: "10px", fontWeight: "500", fontSize: "17px" }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M21 11.5a8.4 8.4 0 0 1-12.4 7.4L3 21l2.1-5.5A8.4 8.4 0 1 1 21 11.5z" />
              </svg>
              Devis WhatsApp
            </a>
          </div>
          <div className="rise d3" style={{ display: "flex", gap: "28px", flexWrap: "wrap", paddingTop: "12px" }}>
            <a href="#avis" style={{ display: "flex", alignItems: "center", gap: "12px", textDecoration: "none", color: "#0B0912" }}>
              <span style={{ fontSize: "34px", fontWeight: "700", letterSpacing: "-.03em" }}>{NOTE_GOOGLE.note}</span>
              <span style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                <Etoiles taille={14} />
                <span style={{ fontSize: "13px", color: "#5E5870" }}>{NOTE_GOOGLE.nombre} avis Google</span>
              </span>
            </a>
            {prixDepart !== null && (
              <>
                <div style={{ width: "1px", background: "rgba(11,9,18,.1)" }}></div>
                <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                  <span style={{ fontSize: "24px", fontWeight: "700", letterSpacing: "-.02em" }}>dès {prixCourt(prixDepart)}</span>
                  <span style={{ fontSize: "13px", color: "#5E5870" }}>nettoyage intérieur</span>
                </div>
              </>
            )}
            <div style={{ width: "1px", background: "rgba(11,9,18,.1)" }}></div>
            <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
              <span style={{ fontSize: "24px", fontWeight: "700", letterSpacing: "-.02em" }}>0 €</span>
              <span style={{ fontSize: "13px", color: "#5E5870" }}>déplacement jusqu&apos;à {TRANCHES_DEPLACEMENT[0].jusquaKm} km</span>
            </div>
          </div>
        </div>
        <div className="rise d2" style={{ flex: "1 1 420px", minWidth: "0", position: "relative", aspectRatio: "3 / 4", maxWidth: "500px", margin: "0 auto", width: "100%" }}>
          <div aria-hidden="true" className="spin" style={{ position: "absolute", inset: "-30px", borderRadius: "50%", border: "1px dashed rgba(124,58,237,.3)" }}></div>
          <div style={{ position: "absolute", inset: "0", borderRadius: "32px", overflow: "hidden", background: "#EDE9FE", boxShadow: "0 50px 120px -40px rgba(91,33,182,.5), 0 0 0 1px rgba(11,9,18,.06)" }}>
            <img fetchPriority="high" decoding="async" loading="eager" src="/images/camion-atelier-x-detailing.webp" alt="Camion-atelier X Detailing pour le lavage auto à domicile à Bordeaux, équipé d'enrouleurs, d'un aspirateur et de produits de nettoyage" style={{ position: "absolute", inset: "0", width: "100%", height: "100%", objectFit: "cover", objectPosition: "50% 62%" }} />
            <div aria-hidden="true" className="scan" style={{ position: "absolute", left: "0", right: "0", height: "2px", background: "linear-gradient(90deg,transparent,#C4B5FD,transparent)", boxShadow: "0 0 22px 6px rgba(167,139,250,.6)" }}></div>
            <div style={{ position: "absolute", left: "18px", top: "18px", display: "flex", alignItems: "center", gap: "8px", padding: "8px 12px", borderRadius: "12px", background: "rgba(255,255,255,.82)", backdropFilter: "blur(10px)", WebkitBackdropFilter: "blur(10px)", fontFamily: "var(--font-geist-mono), ui-monospace, monospace", fontSize: "11px", letterSpacing: ".1em", color: "#0B0912" }}>
              <span className="pulse" style={{ width: "8px", height: "8px", borderRadius: "50%", background: "#10B981" }}></span>
              ATELIER MOBILE · EN ROUTE
            </div>
          </div>
          <div className="float" style={{ position: "absolute", left: "-28px", bottom: "36px", width: "250px", padding: "16px", borderRadius: "20px", background: "rgba(255,255,255,.88)", backdropFilter: "blur(14px)", WebkitBackdropFilter: "blur(14px)", boxShadow: "0 24px 60px -20px rgba(11,9,18,.3)", display: "flex", flexDirection: "column", gap: "10px" }}>
            <span style={{ fontFamily: "var(--font-geist-mono), ui-monospace, monospace", fontSize: "11px", letterSpacing: ".1em", color: "#5E5870" }}>À BORD DU CAMION</span>
            <div style={{ display: "flex", flexDirection: "column", gap: "7px", fontSize: "14px", fontWeight: "500" }}>
              <span style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                <span style={{ width: "6px", height: "6px", borderRadius: "50%", background: "#7C3AED" }}></span>
                Enrouleurs et flexibles
              </span>
              <span style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                <span style={{ width: "6px", height: "6px", borderRadius: "50%", background: "#7C3AED" }}></span>
                Aspirateur pro intégré
              </span>
              <span style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                <span style={{ width: "6px", height: "6px", borderRadius: "50%", background: "#7C3AED" }}></span>
                Produits detailing pro
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
