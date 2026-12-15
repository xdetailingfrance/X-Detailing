import { formatParis } from "@/lib/heure";
import { Unite } from "../Horloge";
import { Bonnet, Fleche } from "../ui";
import type { OffreEnCours } from "./Hero";

/**
 * Bandeau de l'offre de Noël, avec son compte à rebours.
 *
 * Il n'est rendu que tant que l'offre court en base : passé sa date de
 * fin, la page l'oublie d'elle-même, bonnets et couleurs compris.
 */
export default function Offre({ offre }: { offre: OffreEnCours }) {
  const jourDeFin = formatParis(new Date(offre.fin), { day: "numeric", month: "long" });
  return (
    <section id="offre" style={{ padding: "80px clamp(20px,4vw,48px) 40px" }}>
      <div className="rv" style={{ maxWidth: "1240px", margin: "0 auto", position: "relative", borderRadius: "34px", padding: "2px", overflow: "hidden" }}>
        <div aria-hidden="true" className="spin" style={{ position: "absolute", left: "50%", top: "50%", width: "2400px", height: "2400px", margin: "-1200px 0 0 -1200px", background: "conic-gradient(from 0deg, #F4ECEC 0deg, #F4ECEC 200deg, #C8102E 255deg, #F4ECEC 290deg, #0F7B4A 330deg, #F4ECEC 360deg)" }}></div>
        <div style={{ position: "relative", borderRadius: "32px", background: "radial-gradient(ellipse at 0% 0%, #FFE9EC 0%, rgba(255,255,255,0) 55%), radial-gradient(ellipse at 100% 100%, #E3F4EA 0%, #FFFFFF 55%)", padding: "clamp(32px,5vw,64px)", display: "flex", flexWrap: "wrap", gap: "40px", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ flex: "1 1 420px", display: "flex", flexDirection: "column", gap: "18px" }}>
            <span style={{ display: "flex", alignItems: "center", gap: "10px" }}>
              <Bonnet largeur={30} hauteur={26} style={{ transform: "rotate(-12deg)" }} />
              <span style={{ fontFamily: "var(--font-geist-mono), ui-monospace, monospace", fontSize: "12px", letterSpacing: ".18em", color: "#C8102E" }}>OFFRE LIMITÉE · JUSQU&apos;AU {jourDeFin.toUpperCase()}</span>
            </span>
            <h2 style={{ margin: "0", fontWeight: "700", fontSize: "clamp(34px,4.6vw,60px)", lineHeight: "1.02", letterSpacing: "-.04em" }}>Offre de Noël : {offre.mention} sur le nettoyage de votre voiture</h2>
            <p style={{ margin: "0", fontSize: "18px", lineHeight: "1.55", color: "#4A4458", maxWidth: "480px" }}>Toutes les formules de lavage auto à domicile sont à {offre.mention} jusqu&apos;au {jourDeFin}. La remise s&apos;applique automatiquement à la réservation.</p>
          </div>
          <div style={{ flex: "1 1 380px", display: "flex", flexDirection: "column", gap: "22px", alignItems: "flex-start" }}>
            <div role="timer" aria-label="Temps restant avant la fin de l'offre de Noël" style={{ position: "relative", display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: "12px", width: "100%" }}>
              <span style={{ position: "absolute", left: "-20px", top: "-30px", zIndex: "2", display: "block" }}>
                <Bonnet className="hat" largeur={60} hauteur={52} />
              </span>
              <div style={{ borderRadius: "20px", background: "#fff", border: "1px solid rgba(15,123,74,.2)", boxShadow: "0 10px 30px -18px rgba(15,123,74,.45)", padding: "18px 8px", display: "flex", flexDirection: "column", alignItems: "center", gap: "6px" }}>
                <span style={{ fontFamily: "var(--font-geist-mono), ui-monospace, monospace", fontWeight: "500", fontSize: "clamp(30px,3.6vw,46px)", color: "#0B0912" }}>
              <Unite fin={offre.fin} unite="d" />
            </span>
                <span style={{ fontSize: "12px", letterSpacing: ".12em", textTransform: "uppercase", color: "#0F7B4A" }}>Jours</span>
              </div>
              <div style={{ borderRadius: "20px", background: "#fff", border: "1px solid rgba(15,123,74,.2)", boxShadow: "0 10px 30px -18px rgba(15,123,74,.45)", padding: "18px 8px", display: "flex", flexDirection: "column", alignItems: "center", gap: "6px" }}>
                <span style={{ fontFamily: "var(--font-geist-mono), ui-monospace, monospace", fontWeight: "500", fontSize: "clamp(30px,3.6vw,46px)", color: "#0B0912" }}>
              <Unite fin={offre.fin} unite="h" />
            </span>
                <span style={{ fontSize: "12px", letterSpacing: ".12em", textTransform: "uppercase", color: "#0F7B4A" }}>Heures</span>
              </div>
              <div style={{ borderRadius: "20px", background: "#fff", border: "1px solid rgba(15,123,74,.2)", boxShadow: "0 10px 30px -18px rgba(15,123,74,.45)", padding: "18px 8px", display: "flex", flexDirection: "column", alignItems: "center", gap: "6px" }}>
                <span style={{ fontFamily: "var(--font-geist-mono), ui-monospace, monospace", fontWeight: "500", fontSize: "clamp(30px,3.6vw,46px)", color: "#0B0912" }}>
              <Unite fin={offre.fin} unite="m" />
            </span>
                <span style={{ fontSize: "12px", letterSpacing: ".12em", textTransform: "uppercase", color: "#0F7B4A" }}>Min</span>
              </div>
              <div style={{ borderRadius: "20px", background: "#fff", border: "1px solid rgba(15,123,74,.2)", boxShadow: "0 10px 30px -18px rgba(15,123,74,.45)", padding: "18px 8px", display: "flex", flexDirection: "column", alignItems: "center", gap: "6px" }}>
                <span style={{ fontFamily: "var(--font-geist-mono), ui-monospace, monospace", fontWeight: "500", fontSize: "clamp(30px,3.6vw,46px)", color: "#0B0912" }}>
              <Unite fin={offre.fin} unite="s" />
            </span>
                <span style={{ fontSize: "12px", letterSpacing: ".12em", textTransform: "uppercase", color: "#0F7B4A" }}>Sec</span>
              </div>
            </div>
            <a className="btn" href="#formules" style={{ height: "56px", padding: "0 30px", borderRadius: "999px", background: "#C8102E", color: "#fff", textDecoration: "none", display: "flex", alignItems: "center", gap: "10px", fontWeight: "600", fontSize: "17px" }}>
              J&apos;en profite
              <Fleche />
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
