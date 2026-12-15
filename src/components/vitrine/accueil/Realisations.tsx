/* eslint-disable @next/next/no-img-element -- photos déjà converties en WebP, servies telles quelles */
export default function Realisations() {
  return (
    <section id="realisations" style={{ padding: "80px clamp(20px,4vw,48px)" }}>
      <div style={{ maxWidth: "1240px", margin: "0 auto", display: "flex", flexDirection: "column", gap: "40px" }}>
        <div className="rv" style={{ display: "flex", flexWrap: "wrap", gap: "24px", justifyContent: "space-between", alignItems: "flex-end" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
            <span style={{ fontFamily: "var(--font-geist-mono), ui-monospace, monospace", fontSize: "12px", letterSpacing: ".18em", color: "#6D28D9" }}>RÉALISATIONS</span>
            <h2 style={{ margin: "0", fontWeight: "700", fontSize: "clamp(32px,4.2vw,56px)", lineHeight: "1.04", letterSpacing: "-.04em" }}>
              Nettoyage intérieur de voiture :
              <br />
              nos réalisations à Bordeaux
            </h2>
          </div>
          <p style={{ margin: "0", maxWidth: "400px", fontSize: "17px", lineHeight: "1.55", color: "#4A4458" }}>De la Mini à la Porsche, chaque véhicule repart net jusque dans les coutures : sièges, plastiques, moquettes et coffre.</p>
        </div>
        <div className="v-realisations" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: "16px" }}>
          <figure className="zoom rv" style={{ margin: "0", position: "relative", aspectRatio: "3 / 4", borderRadius: "26px", overflow: "hidden", background: "#F3F1F8", boxShadow: "0 30px 70px -45px rgba(11,9,18,.5)" }}>
            <img decoding="async" loading="lazy" src="/images/lavage-auto-domicile-bordeaux-volkswagen-tiguan.webp" alt="Volkswagen Tiguan nettoyé, volant protégé par un film, microfibre et carte X Detailing posées" style={{ position: "absolute", inset: "0", width: "100%", height: "100%", objectFit: "cover", objectPosition: "50% 60%" }} />
            <figcaption style={{ position: "absolute", left: "12px", right: "12px", bottom: "12px", padding: "12px 14px", borderRadius: "14px", background: "rgba(255,255,255,.9)", backdropFilter: "blur(12px)", WebkitBackdropFilter: "blur(12px)", display: "flex", justifyContent: "space-between", alignItems: "center", gap: "10px" }}>
              <span style={{ display: "flex", flexDirection: "column", gap: "1px", minWidth: "0" }}>
                <strong style={{ fontSize: "15px", letterSpacing: "-.01em" }}>Volkswagen Tiguan</strong>
                <span style={{ fontSize: "12px", color: "#5E5870" }}>Rendu protégé, carte et microfibre X</span>
              </span>
              <span style={{ padding: "4px 9px", borderRadius: "999px", background: "#F5F3FF", color: "#6D28D9", fontSize: "11px", fontWeight: "600", flexShrink: "0" }}>Bordeaux</span>
            </figcaption>
          </figure>
          <figure className="zoom rv" style={{ margin: "0", position: "relative", aspectRatio: "3 / 4", borderRadius: "26px", overflow: "hidden", background: "#F3F1F8", boxShadow: "0 30px 70px -45px rgba(11,9,18,.5)" }}>
            <img decoding="async" loading="lazy" src="/images/nettoyage-interieur-porsche-bordeaux.webp" alt="Intérieur cuir et alcantara d’une Porsche après nettoyage" style={{ position: "absolute", inset: "0", width: "100%", height: "100%", objectFit: "cover", objectPosition: "50% 55%" }} />
            <figcaption style={{ position: "absolute", left: "12px", right: "12px", bottom: "12px", padding: "12px 14px", borderRadius: "14px", background: "rgba(255,255,255,.9)", backdropFilter: "blur(12px)", WebkitBackdropFilter: "blur(12px)", display: "flex", justifyContent: "space-between", alignItems: "center", gap: "10px" }}>
              <span style={{ display: "flex", flexDirection: "column", gap: "1px", minWidth: "0" }}>
                <strong style={{ fontSize: "15px", letterSpacing: "-.01em" }}>Porsche</strong>
                <span style={{ fontSize: "12px", color: "#5E5870" }}>Cuir, alcantara, moquettes</span>
              </span>
              <span style={{ padding: "4px 9px", borderRadius: "999px", background: "#F5F3FF", color: "#6D28D9", fontSize: "11px", fontWeight: "600", flexShrink: "0" }}>Intérieur</span>
            </figcaption>
          </figure>
          <figure className="zoom rv" style={{ margin: "0", position: "relative", aspectRatio: "3 / 4", borderRadius: "26px", overflow: "hidden", background: "#F3F1F8", boxShadow: "0 30px 70px -45px rgba(11,9,18,.5)" }}>
            <img decoding="async" loading="lazy" src="/images/nettoyage-interieur-bmw-118d-bordeaux.webp" alt="Poste de conduite d’une BMW 118d après nettoyage intérieur à domicile" style={{ position: "absolute", inset: "0", width: "100%", height: "100%", objectFit: "cover", objectPosition: "50% 45%" }} />
            <figcaption style={{ position: "absolute", left: "12px", right: "12px", bottom: "12px", padding: "12px 14px", borderRadius: "14px", background: "rgba(255,255,255,.9)", backdropFilter: "blur(12px)", WebkitBackdropFilter: "blur(12px)", display: "flex", justifyContent: "space-between", alignItems: "center", gap: "10px" }}>
              <span style={{ display: "flex", flexDirection: "column", gap: "1px", minWidth: "0" }}>
                <strong style={{ fontSize: "15px", letterSpacing: "-.01em" }}>BMW 118d</strong>
                <span style={{ fontSize: "12px", color: "#5E5870" }}>Sièges, plastiques, volant</span>
              </span>
              <span style={{ padding: "4px 9px", borderRadius: "999px", background: "#F5F3FF", color: "#6D28D9", fontSize: "11px", fontWeight: "600", flexShrink: "0" }}>Intérieur</span>
            </figcaption>
          </figure>
          <figure className="zoom rv" style={{ margin: "0", position: "relative", aspectRatio: "3 / 4", borderRadius: "26px", overflow: "hidden", background: "#F3F1F8", boxShadow: "0 30px 70px -45px rgba(11,9,18,.5)" }}>
            <img decoding="async" loading="lazy" src="/images/nettoyage-interieur-mini-clubman-bordeaux.webp" alt="Intérieur d’une Mini Clubman après nettoyage" style={{ position: "absolute", inset: "0", width: "100%", height: "100%", objectFit: "cover", objectPosition: "50% 55%" }} />
            <figcaption style={{ position: "absolute", left: "12px", right: "12px", bottom: "12px", padding: "12px 14px", borderRadius: "14px", background: "rgba(255,255,255,.9)", backdropFilter: "blur(12px)", WebkitBackdropFilter: "blur(12px)", display: "flex", justifyContent: "space-between", alignItems: "center", gap: "10px" }}>
              <span style={{ display: "flex", flexDirection: "column", gap: "1px", minWidth: "0" }}>
                <strong style={{ fontSize: "15px", letterSpacing: "-.01em" }}>Mini Clubman</strong>
                <span style={{ fontSize: "12px", color: "#5E5870" }}>Sièges tissu, tableau de bord</span>
              </span>
              <span style={{ padding: "4px 9px", borderRadius: "999px", background: "#F5F3FF", color: "#6D28D9", fontSize: "11px", fontWeight: "600", flexShrink: "0" }}>Intérieur</span>
            </figcaption>
          </figure>
          <figure className="zoom rv" style={{ margin: "0", position: "relative", aspectRatio: "3 / 4", borderRadius: "26px", overflow: "hidden", background: "#F3F1F8", boxShadow: "0 30px 70px -45px rgba(11,9,18,.5)" }}>
            <img decoding="async" loading="lazy" src="/images/nettoyage-interieur-peugeot-bordeaux.webp" alt="Habitacle d’une Peugeot blanche portière ouverte après nettoyage" style={{ position: "absolute", inset: "0", width: "100%", height: "100%", objectFit: "cover", objectPosition: "50% 45%" }} />
            <figcaption style={{ position: "absolute", left: "12px", right: "12px", bottom: "12px", padding: "12px 14px", borderRadius: "14px", background: "rgba(255,255,255,.9)", backdropFilter: "blur(12px)", WebkitBackdropFilter: "blur(12px)", display: "flex", justifyContent: "space-between", alignItems: "center", gap: "10px" }}>
              <span style={{ display: "flex", flexDirection: "column", gap: "1px", minWidth: "0" }}>
                <strong style={{ fontSize: "15px", letterSpacing: "-.01em" }}>Peugeot</strong>
                <span style={{ fontSize: "12px", color: "#5E5870" }}>Planche de bord, seuils, sièges</span>
              </span>
              <span style={{ padding: "4px 9px", borderRadius: "999px", background: "#F5F3FF", color: "#6D28D9", fontSize: "11px", fontWeight: "600", flexShrink: "0" }}>Intérieur</span>
            </figcaption>
          </figure>
          <figure className="zoom rv" style={{ margin: "0", position: "relative", aspectRatio: "3 / 4", borderRadius: "26px", overflow: "hidden", background: "#F3F1F8", boxShadow: "0 30px 70px -45px rgba(11,9,18,.5)" }}>
            <img decoding="async" loading="lazy" src="/images/nettoyage-coffre-suv-bordeaux.webp" alt="Coffre de SUV aspiré, moquette lignée" style={{ position: "absolute", inset: "0", width: "100%", height: "100%", objectFit: "cover", objectPosition: "50% 60%" }} />
            <figcaption style={{ position: "absolute", left: "12px", right: "12px", bottom: "12px", padding: "12px 14px", borderRadius: "14px", background: "rgba(255,255,255,.9)", backdropFilter: "blur(12px)", WebkitBackdropFilter: "blur(12px)", display: "flex", justifyContent: "space-between", alignItems: "center", gap: "10px" }}>
              <span style={{ display: "flex", flexDirection: "column", gap: "1px", minWidth: "0" }}>
                <strong style={{ fontSize: "15px", letterSpacing: "-.01em" }}>SUV</strong>
                <span style={{ fontSize: "12px", color: "#5E5870" }}>Coffre aspiré, finition lignée</span>
              </span>
              <span style={{ padding: "4px 9px", borderRadius: "999px", background: "#F5F3FF", color: "#6D28D9", fontSize: "11px", fontWeight: "600", flexShrink: "0" }}>Coffre</span>
            </figcaption>
          </figure>
          <figure className="zoom rv" style={{ margin: "0", position: "relative", aspectRatio: "3 / 4", borderRadius: "26px", overflow: "hidden", background: "#F3F1F8", boxShadow: "0 30px 70px -45px rgba(11,9,18,.5)" }}>
            <img decoding="async" loading="lazy" src="/images/nettoyage-console-volkswagen-bordeaux.webp" alt="Console centrale d’une Volkswagen nettoyée avec microfibre X Detailing" style={{ position: "absolute", inset: "0", width: "100%", height: "100%", objectFit: "cover", objectPosition: "50% 50%" }} />
            <figcaption style={{ position: "absolute", left: "12px", right: "12px", bottom: "12px", padding: "12px 14px", borderRadius: "14px", background: "rgba(255,255,255,.9)", backdropFilter: "blur(12px)", WebkitBackdropFilter: "blur(12px)", display: "flex", justifyContent: "space-between", alignItems: "center", gap: "10px" }}>
              <span style={{ display: "flex", flexDirection: "column", gap: "1px", minWidth: "0" }}>
                <strong style={{ fontSize: "15px", letterSpacing: "-.01em" }}>Volkswagen</strong>
                <span style={{ fontSize: "12px", color: "#5E5870" }}>Console, écran, cuir</span>
              </span>
              <span style={{ padding: "4px 9px", borderRadius: "999px", background: "#F5F3FF", color: "#6D28D9", fontSize: "11px", fontWeight: "600", flexShrink: "0" }}>Détails</span>
            </figcaption>
          </figure>
          <figure className="zoom rv" style={{ margin: "0", position: "relative", aspectRatio: "3 / 4", borderRadius: "26px", overflow: "hidden", background: "#F3F1F8", boxShadow: "0 30px 70px -45px rgba(11,9,18,.5)" }}>
            <img decoding="async" loading="lazy" src="/images/nettoyage-console-renault-bordeaux.webp" alt="Console d’une Renault nettoyée avec carte et microfibre X Detailing" style={{ position: "absolute", inset: "0", width: "100%", height: "100%", objectFit: "cover", objectPosition: "50% 50%" }} />
            <figcaption style={{ position: "absolute", left: "12px", right: "12px", bottom: "12px", padding: "12px 14px", borderRadius: "14px", background: "rgba(255,255,255,.9)", backdropFilter: "blur(12px)", WebkitBackdropFilter: "blur(12px)", display: "flex", justifyContent: "space-between", alignItems: "center", gap: "10px" }}>
              <span style={{ display: "flex", flexDirection: "column", gap: "1px", minWidth: "0" }}>
                <strong style={{ fontSize: "15px", letterSpacing: "-.01em" }}>Renault</strong>
                <span style={{ fontSize: "12px", color: "#5E5870" }}>Console et levier remis à neuf</span>
              </span>
              <span style={{ padding: "4px 9px", borderRadius: "999px", background: "#F5F3FF", color: "#6D28D9", fontSize: "11px", fontWeight: "600", flexShrink: "0" }}>Détails</span>
            </figcaption>
          </figure>
        </div>
      </div>
    </section>
  );
}
