/* eslint-disable @next/next/no-img-element -- photos déjà converties en WebP, servies telles quelles */
/**
 * « Comment ça marche », en trois étapes illustrées.
 *
 * `promotion` est la mention de l'offre en cours (« −10 % ») : l'étiquette
 * qui flotte sur l'illustration de réservation n'apparaît que si une offre
 * court réellement.
 */
export default function Fonctionnement({ promotion }: { promotion: string | null }) {
  return (
    <section id="fonctionnement" style={{ padding: "96px clamp(20px,4vw,48px) 40px" }}>
      <div style={{ maxWidth: "1240px", margin: "0 auto", display: "flex", flexDirection: "column", gap: "44px" }}>
        <div className="rv" style={{ display: "flex", flexWrap: "wrap", gap: "24px", justifyContent: "space-between", alignItems: "flex-end" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
            <span style={{ fontFamily: "var(--font-geist-mono), ui-monospace, monospace", fontSize: "12px", letterSpacing: ".18em", color: "#6D28D9" }}>COMMENT ÇA MARCHE</span>
            <h2 style={{ margin: "0", fontWeight: "700", fontSize: "clamp(32px,4.2vw,56px)", lineHeight: "1.04", letterSpacing: "-.04em" }}>
              Comment se passe un lavage
              <br />
              auto à domicile ?
            </h2>
          </div>
          <p style={{ margin: "0", maxWidth: "400px", fontSize: "17px", lineHeight: "1.55", color: "#4A4458" }}>Trois étapes, aucun déplacement de votre part. Vous réservez en ligne, on vient nettoyer votre voiture là où elle est garée.</p>
        </div>
        <ol style={{ margin: "0", padding: "0", listStyle: "none", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(290px, 1fr))", gap: "18px" }}>
          <li className="card rv" style={{ borderRadius: "28px", border: "1px solid rgba(11,9,18,.08)", background: "#FAFAFC", overflow: "hidden", display: "flex", flexDirection: "column" }}>
            <div style={{ height: "240px", background: "radial-gradient(ellipse at 50% 100%, #EDE9FE, #FAFAFC 70%)", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <svg width="300" height="180" viewBox="0 0 300 180" role="img" aria-label="Animation : réservation d'un créneau sur téléphone">
                <rect x="104" y="12" width="92" height="160" rx="16" fill="#fff" stroke="#0B0912" strokeWidth="2" />
                <rect x="134" y="20" width="32" height="5" rx="2.5" fill="#0B0912" />
                <text x="118" y="46" fontFamily="Inter, sans-serif" fontSize="9" fontWeight="600" fill="#0B0912">DÉCEMBRE</text>
                <g fill="#EFEDF5">
                  <rect x="116" y="56" width="18" height="16" rx="4" />
                  <rect x="141" y="56" width="18" height="16" rx="4" />
                  <rect x="166" y="56" width="18" height="16" rx="4" />
                  <rect x="116" y="78" width="18" height="16" rx="4" />
                  <rect x="166" y="78" width="18" height="16" rx="4" />
                  <rect x="116" y="100" width="18" height="16" rx="4" />
                  <rect x="141" y="100" width="18" height="16" rx="4" />
                  <rect x="166" y="100" width="18" height="16" rx="4" />
                </g>
                <rect x="141" y="78" width="18" height="16" rx="4" fill="#7C3AED" />
                <circle className="fx rip" cx="150" cy="86" r="12" fill="none" stroke="#7C3AED" strokeWidth="2" />
                <rect x="116" y="130" width="68" height="26" rx="13" fill="#0B0912" />
                <path className="draw" d="M140 143 l7 7 l13 -13" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
                {promotion && (
                  <g className="fx lift">
                    <rect x="212" y="40" width="66" height="26" rx="13" fill="#fff" stroke="rgba(11,9,18,.1)" />
                    <text x="224" y="57" fontFamily="Inter, sans-serif" fontSize="10" fontWeight="600" fill="#6D28D9">{promotion} ✓</text>
                  </g>
                )}
              </svg>
            </div>
            <div style={{ padding: "26px 28px 30px", display: "flex", flexDirection: "column", gap: "10px" }}>
              <span style={{ fontFamily: "var(--font-geist-mono), ui-monospace, monospace", fontSize: "12px", color: "#6D28D9", letterSpacing: ".12em" }}>ÉTAPE 01</span>
              <h3 style={{ margin: "0", fontWeight: "700", fontSize: "23px", letterSpacing: "-.03em" }}>Réservez votre créneau en ligne</h3>
              <p style={{ margin: "0", fontSize: "16px", lineHeight: "1.55", color: "#4A4458" }}>Choisissez la formule de nettoyage et l&apos;horaire qui vous arrange. L&apos;acompte de 10 % n&apos;est débité que lorsqu&apos;un laveur accepte.</p>
            </div>
          </li>
          <li className="card rv" style={{ borderRadius: "28px", border: "1px solid rgba(11,9,18,.08)", background: "#FAFAFC", overflow: "hidden", display: "flex", flexDirection: "column" }}>
            <div className="zoom" style={{ height: "240px", position: "relative", overflow: "hidden", background: "#EDE9FE" }}>
              <img decoding="async" loading="lazy" src="/images/camion-atelier-x-detailing.webp" alt="Camion-atelier X Detailing équipé pour le lavage auto à domicile" style={{ position: "absolute", inset: "0", width: "100%", height: "100%", objectFit: "cover", objectPosition: "50% 70%" }} />
              <span style={{ position: "absolute", left: "14px", top: "14px", display: "flex", alignItems: "center", gap: "8px", padding: "7px 11px", borderRadius: "10px", background: "rgba(255,255,255,.86)", backdropFilter: "blur(10px)", WebkitBackdropFilter: "blur(10px)", fontFamily: "var(--font-geist-mono), ui-monospace, monospace", fontSize: "11px", letterSpacing: ".1em", color: "#0B0912" }}>
                <span className="pulse" style={{ width: "7px", height: "7px", borderRadius: "50%", background: "#10B981" }}></span>
                CAMION-ATELIER
              </span>
            </div>
            <div style={{ padding: "26px 28px 30px", display: "flex", flexDirection: "column", gap: "10px" }}>
              <span style={{ fontFamily: "var(--font-geist-mono), ui-monospace, monospace", fontSize: "12px", color: "#6D28D9", letterSpacing: ".12em" }}>ÉTAPE 02</span>
              <h3 style={{ margin: "0", fontWeight: "700", fontSize: "23px", letterSpacing: "-.03em" }}>On vient laver votre voiture</h3>
              <p style={{ margin: "0", fontSize: "16px", lineHeight: "1.55", color: "#4A4458" }}>Le camion-atelier arrive à votre domicile ou à votre bureau avec enrouleurs, aspirateur pro et produits. Vous n&apos;avez rien à préparer.</p>
            </div>
          </li>
          <li className="card rv" style={{ borderRadius: "28px", border: "1px solid rgba(11,9,18,.08)", background: "#FAFAFC", overflow: "hidden", display: "flex", flexDirection: "column" }}>
            <div className="zoom" style={{ height: "240px", position: "relative", overflow: "hidden", background: "#EDE9FE" }}>
              <img decoding="async" loading="lazy" src="/images/nettoyage-interieur-porsche-bordeaux.webp" alt="Intérieur de Porsche nettoyé à domicile par X Detailing" style={{ position: "absolute", inset: "0", width: "100%", height: "100%", objectFit: "cover", objectPosition: "50% 50%" }} />
              <span style={{ position: "absolute", left: "14px", top: "14px", display: "flex", alignItems: "center", gap: "8px", padding: "7px 11px", borderRadius: "10px", background: "rgba(255,255,255,.86)", backdropFilter: "blur(10px)", WebkitBackdropFilter: "blur(10px)", fontFamily: "var(--font-geist-mono), ui-monospace, monospace", fontSize: "11px", letterSpacing: ".1em", color: "#0B0912" }}>
                <span className="pulse" style={{ width: "7px", height: "7px", borderRadius: "50%", background: "#10B981" }}></span>
                PRESTATION TERMINÉE
              </span>
            </div>
            <div style={{ padding: "26px 28px 30px", display: "flex", flexDirection: "column", gap: "10px" }}>
              <span style={{ fontFamily: "var(--font-geist-mono), ui-monospace, monospace", fontSize: "12px", color: "#6D28D9", letterSpacing: ".12em" }}>ÉTAPE 03</span>
              <h3 style={{ margin: "0", fontWeight: "700", fontSize: "23px", letterSpacing: "-.03em" }}>Votre voiture comme neuve</h3>
              <p style={{ margin: "0", fontSize: "16px", lineHeight: "1.55", color: "#4A4458" }}>Contrôle final avec vous, photos avant/après, et le solde se règle sur place une fois la prestation terminée.</p>
            </div>
          </li>
        </ol>
      </div>
    </section>
  );
}
