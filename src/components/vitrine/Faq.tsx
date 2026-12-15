"use client";

import { useState } from "react";

export type QuestionReponse = { q: string; r: string };

/*
 * Questions en accordéon. La première est ouverte à l'arrivée.
 *
 * Les réponses fermées restent dans le document, seulement masquées : un
 * moteur les lit, et les données structurées FAQPage de la page citent
 * exactement le même texte.
 */
export default function Faq({ questions }: { questions: QuestionReponse[] }) {
  const [ouvertes, setOuvertes] = useState<Set<number>>(() => new Set([0]));

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
      {questions.map((question, i) => {
        const ouverte = ouvertes.has(i);
        return (
          <div
            key={question.q}
            style={{
              borderRadius: "20px",
              border: `1px solid ${ouverte ? "rgba(124,58,237,.4)" : "rgba(11,9,18,.08)"}`,
              background: ouverte ? "#FAF8FF" : "#FFFFFF",
              overflow: "hidden",
            }}
          >
            <h3 style={{ margin: 0 }}>
              <button
                type="button"
                aria-expanded={ouverte}
                onClick={() =>
                  setOuvertes((avant) => {
                    const apres = new Set(avant);
                    if (apres.has(i)) apres.delete(i);
                    else apres.add(i);
                    return apres;
                  })
                }
                style={{
                  width: "100%",
                  minHeight: "64px",
                  padding: "18px 24px",
                  background: "none",
                  border: 0,
                  color: "#0B0912",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: "16px",
                  font: "inherit",
                  fontWeight: 600,
                  fontSize: "18px",
                  letterSpacing: "-.01em",
                  textAlign: "left",
                  cursor: "pointer",
                }}
              >
                {question.q}
                <span aria-hidden="true" style={{ fontSize: "24px", fontWeight: 400, color: "#7C3AED", flexShrink: 0 }}>
                  {ouverte ? "−" : "+"}
                </span>
              </button>
            </h3>
            <p
              hidden={!ouverte}
              style={{ margin: 0, padding: "0 24px 22px", fontSize: "16px", lineHeight: 1.6, color: "#4A4458" }}
            >
              {question.r}
            </p>
          </div>
        );
      })}
    </div>
  );
}

/** Données structurées FAQPage, à partir des mêmes questions que l'accordéon. */
export function DonneesFaq({ questions }: { questions: QuestionReponse[] }) {
  const donnees = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: questions.map((question) => ({
      "@type": "Question",
      name: question.q,
      acceptedAnswer: { "@type": "Answer", text: question.r },
    })),
  };
  return (
    <script
      type="application/ld+json"
      // Le « < » est échappé : un texte de réponse ne doit jamais pouvoir
      // refermer la balise.
      dangerouslySetInnerHTML={{ __html: JSON.stringify(donnees).replace(/</g, "\\u003c") }}
    />
  );
}
