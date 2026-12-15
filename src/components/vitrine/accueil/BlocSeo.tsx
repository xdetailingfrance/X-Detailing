export default function BlocSeo() {
  return (
    <section id="lavage-auto-domicile-bordeaux" style={{ padding: "96px clamp(20px,4vw,48px) 40px" }}>
      <div style={{ maxWidth: "1240px", margin: "0 auto", display: "flex", flexDirection: "column", gap: "40px" }}>
        <div className="rv" style={{ display: "flex", flexDirection: "column", gap: "14px", maxWidth: "820px" }}>
          <span style={{ fontFamily: "var(--font-geist-mono), ui-monospace, monospace", fontSize: "12px", letterSpacing: ".18em", color: "#6D28D9" }}>X DETAILING</span>
          <h2 style={{ margin: "0", fontWeight: "700", fontSize: "clamp(32px,4.2vw,56px)", lineHeight: "1.04", letterSpacing: "-.04em" }}>Nettoyage de voiture à domicile à Bordeaux et en Gironde</h2>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: "32px" }}>
          <div className="rv" style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
            <h3 style={{ margin: "0", fontWeight: "700", fontSize: "21px", letterSpacing: "-.02em" }}>Un lavage auto sans vous déplacer</h3>
            <p style={{ margin: "0", fontSize: "16px", lineHeight: "1.65", color: "#4A4458" }}>Plus besoin de passer une heure en station de lavage. X Detailing se déplace avec un camion-atelier entièrement équipé pour le lavage de votre voiture à domicile, sur votre lieu de travail ou devant chez vous, à Bordeaux et dans un rayon de 30 km.</p>
          </div>
          <div className="rv" style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
            <h3 style={{ margin: "0", fontWeight: "700", fontSize: "21px", letterSpacing: "-.02em" }}>Nettoyage intérieur : sièges, plastiques, moquettes</h3>
            <p style={{ margin: "0", fontSize: "16px", lineHeight: "1.65", color: "#4A4458" }}>Aspiration complète, dépoussiérage des plastiques, seuils de portes et vitres : le nettoyage intérieur de votre voiture est fait à la main, surface par surface. Pour un résultat complet, ajoutez le lavage extérieur de la carrosserie, des jantes et des vitres.</p>
          </div>
          <div className="rv" style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
            <h3 style={{ margin: "0", fontWeight: "700", fontSize: "21px", letterSpacing: "-.02em" }}>Particuliers, professionnels et concessions</h3>
            <p style={{ margin: "0", fontSize: "16px", lineHeight: "1.65", color: "#4A4458" }}>Voiture personnelle, véhicule de fonction ou préparation avant revente : nos formules concession offrent un rendu showroom. Nous intervenons à Mérignac, Pessac, Talence, Bègles, Le Bouscat, Lormont et dans toute la métropole bordelaise.</p>
          </div>
        </div>
      </div>
    </section>
  );
}
