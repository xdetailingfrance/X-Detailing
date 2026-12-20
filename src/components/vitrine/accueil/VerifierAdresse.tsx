"use client";

import { useEffect, useState } from "react";
import ListeAttente from "../ListeAttente";

type Lieu = { adresse: string; codePostal: string; ville: string };
type Resultat = { refus: true } | { refus: false; texte: string };

/** « Venez-vous chez moi ? » : la réponse, et le prix du trajet, avant de réserver. */
export default function VerifierAdresse() {
  const [texte, setTexte] = useState("");
  const [lieu, setLieu] = useState<Lieu | null>(null);
  const [trouvees, setTrouvees] = useState<{ q: string; adresses: Lieu[] }>({ q: "", adresses: [] });
  const [resultat, setResultat] = useState<Resultat | null>(null);
  const q = texte.trim();

  useEffect(() => {
    if (lieu || q.length < 4) return;
    const arret = new AbortController();
    const t = setTimeout(() => {
      fetch(`/api/reservation/adresses?q=${encodeURIComponent(q)}`, { signal: arret.signal })
        .then((r) => (r.ok ? r.json() : { adresses: [] }))
        .then((d) => setTrouvees({ q, adresses: d.adresses }))
        .catch(() => {});
    }, 300);
    return () => {
      clearTimeout(t);
      arret.abort();
    };
  }, [lieu, q]);

  async function choisir(l: Lieu) {
    setLieu(l);
    setTexte(`${l.adresse}, ${l.codePostal} ${l.ville}`);
    setResultat(null);
    try {
      const res = await fetch("/api/reservation/deplacement", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(l) });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error);
      setResultat(d.horsBareme ? { refus: true } : { refus: false, texte: d.frais ? `On vient chez vous. Déplacement : ${d.frais} €.` : "On vient chez vous. Déplacement offert." });
    } catch (e) {
      setResultat({ refus: false, texte: (e instanceof Error && e.message) || "Vérification impossible pour le moment." });
    }
  }

  const liste = !lieu && q.length >= 4 ? trouvees.adresses : [];
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "10px", maxWidth: "540px" }}>
      <label style={{ display: "flex", flexDirection: "column", gap: "8px", fontSize: "15px", fontWeight: 600 }}>
        Venons-nous chez vous ?
        <input
          value={texte}
          onChange={(e) => {
            setTexte(e.target.value);
            setLieu(null);
            setResultat(null);
          }}
          placeholder="Votre adresse"
          autoComplete="street-address"
          maxLength={160}
          style={{ height: "52px", borderRadius: "999px", border: "1px solid rgba(11,9,18,.18)", padding: "0 20px", fontSize: "16px", background: "#fff", color: "#0B0912" }}
        />
      </label>
      {liste.length > 0 && (
        <ul aria-label="Adresses trouvées" style={{ margin: 0, padding: 0, listStyle: "none", border: "1px solid rgba(11,9,18,.1)", borderRadius: "18px", overflow: "hidden", background: "#fff" }}>
          {liste.map((l) => (
            <li key={`${l.adresse}${l.codePostal}`}>
              <button type="button" onClick={() => void choisir(l)} style={{ width: "100%", textAlign: "left", padding: "12px 18px", border: 0, borderTop: "1px solid rgba(11,9,18,.06)", background: "none", cursor: "pointer", fontSize: "15px", color: "#0B0912" }}>
                <strong>{l.adresse}</strong> · {l.codePostal} {l.ville}
              </button>
            </li>
          ))}
        </ul>
      )}
      <div aria-live="polite">
        {lieu && !resultat && <span style={{ fontSize: "15px", color: "#5E5870" }}>Calcul du trajet…</span>}
        {resultat && !resultat.refus && <strong style={{ fontSize: "16px" }}>{resultat.texte}</strong>}
        {lieu && resultat?.refus && <ListeAttente key={lieu.codePostal} ville={lieu.ville} codePostal={lieu.codePostal} />}
      </div>
    </div>
  );
}
