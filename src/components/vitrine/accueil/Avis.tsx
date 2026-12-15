import { ENTREPRISE } from "@/lib/entreprise";
import { AVIS, NOTE_GOOGLE, type Avis as AvisClient } from "@/lib/vitrine";
import { Etoiles, Surtitre, TITRE_SECTION } from "../ui";

function Carte({ avis, masquee }: { avis: AvisClient; masquee: boolean }) {
  return (
    <div
      aria-hidden={masquee ? true : undefined}
      style={{
        width: "360px",
        borderRadius: "22px",
        border: "1px solid rgba(11,9,18,.07)",
        background: "#fff",
        padding: "24px",
        display: "flex",
        flexDirection: "column",
        gap: "14px",
        boxShadow: "0 14px 40px -28px rgba(11,9,18,.3)",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
        <span
          style={{
            width: "42px",
            height: "42px",
            borderRadius: "50%",
            background: "linear-gradient(135deg,#7C3AED,#C4B5FD)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontWeight: 700,
            fontSize: "17px",
            color: "#fff",
          }}
        >
          {avis.auteur.charAt(0)}
        </span>
        <div style={{ display: "flex", flexDirection: "column", gap: "2px", flexGrow: 1 }}>
          <strong style={{ fontSize: "15px" }}>{avis.auteur}</strong>
          <span style={{ fontSize: "12px", color: "#5E5870" }}>
            {avis.date}
            {avis.lieu ? ` · ${avis.lieu}` : ""}
          </span>
        </div>
        <Etoiles taille={12} ecart="1px" />
      </div>
      <p
        style={{
          margin: 0,
          fontSize: "15px",
          lineHeight: 1.55,
          color: "#1F1A2E",
          display: "-webkit-box",
          WebkitLineClamp: 5,
          WebkitBoxOrient: "vertical",
          overflow: "hidden",
        }}
      >
        {avis.texte}
      </p>
    </div>
  );
}

/**
 * Avis de la fiche Google, sur deux rangées qui défilent en sens opposés.
 *
 * Chaque rangée est posée deux fois pour boucler sans raccord ; la copie
 * est masquée aux lecteurs d'écran, qui liraient sinon chaque avis en double.
 */
export default function Avis() {
  return (
    <section
      id="avis"
      style={{
        padding: "80px 0",
        background: "#FAFAFC",
        borderTop: "1px solid rgba(11,9,18,.05)",
        borderBottom: "1px solid rgba(11,9,18,.05)",
      }}
    >
      <div
        className="rv"
        style={{
          maxWidth: "1240px",
          margin: "0 auto",
          padding: "0 clamp(20px,4vw,48px)",
          display: "flex",
          flexWrap: "wrap",
          gap: "32px",
          justifyContent: "space-between",
          alignItems: "flex-end",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          <Surtitre>AVIS GOOGLE VÉRIFIÉS</Surtitre>
          <h2 style={TITRE_SECTION}>
            Avis clients sur notre
            <br />
            lavage auto à domicile
          </h2>
        </div>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "20px",
            padding: "20px 24px",
            borderRadius: "22px",
            border: "1px solid rgba(11,9,18,.08)",
            background: "#fff",
            boxShadow: "0 20px 50px -30px rgba(11,9,18,.25)",
          }}
        >
          <svg width="34" height="34" viewBox="0 0 48 48" aria-hidden="true">
            <path
              fill="#FFC107"
              d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.4-.4-3.5z"
            />
            <path
              fill="#FF3D00"
              d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"
            />
            <path
              fill="#4CAF50"
              d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"
            />
            <path
              fill="#1976D2"
              d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"
            />
          </svg>
          <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
              <span style={{ fontSize: "30px", fontWeight: 700, letterSpacing: "-.03em" }}>{NOTE_GOOGLE.note}</span>
              <Etoiles taille={16} />
            </div>
            <span style={{ fontSize: "14px", color: "#5E5870" }}>
              Note basée sur <strong style={{ color: "#0B0912" }}>{NOTE_GOOGLE.nombre} avis</strong> Google
            </span>
          </div>
        </div>
      </div>

      <div
        style={{
          marginTop: "44px",
          display: "flex",
          flexDirection: "column",
          gap: "18px",
          maskImage: "linear-gradient(90deg,transparent,#000 8%,#000 92%,transparent)",
          WebkitMaskImage: "linear-gradient(90deg,transparent,#000 8%,#000 92%,transparent)",
        }}
      >
        {AVIS.map((rangee, i) => (
          <div key={i} className={i % 2 === 0 ? "mq" : "mqr"} style={{ display: "flex", gap: "18px", width: "max-content" }}>
            {[0, 1].map((copie) =>
              rangee.map((avis) => <Carte key={`${copie}-${avis.auteur}`} avis={avis} masquee={copie === 1} />)
            )}
          </div>
        ))}
      </div>

      <div
        style={{
          maxWidth: "1240px",
          margin: "36px auto 0",
          padding: "0 clamp(20px,4vw,48px)",
          display: "flex",
          gap: "12px",
          flexWrap: "wrap",
        }}
      >
        <a
          href={ENTREPRISE.ficheGoogle}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            height: "48px",
            padding: "0 22px",
            borderRadius: "999px",
            border: "1px solid rgba(11,9,18,.14)",
            background: "#fff",
            color: "#0B0912",
            textDecoration: "none",
            display: "flex",
            alignItems: "center",
            fontSize: "15px",
            fontWeight: 500,
          }}
        >
          Voir tous les avis sur Google
        </a>
        <a
          href={ENTREPRISE.avisGoogle}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            height: "48px",
            padding: "0 22px",
            borderRadius: "999px",
            color: "#6D28D9",
            textDecoration: "none",
            display: "flex",
            alignItems: "center",
            fontSize: "15px",
            fontWeight: 500,
          }}
        >
          Laisser un avis →
        </a>
      </div>
    </section>
  );
}
