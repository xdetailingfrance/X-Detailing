"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { haversineKm } from "@/lib/geo";
import { BOUTON, envoyer } from "../envoyer";

type Commune = { code: string; nom: string; codesPostaux: string[]; contour: [number, number][][] };
type Carte = {
  communes: Commune[];
  prises: { code: string; secteurId: string; nom: string }[];
  maison: { nom: string; latitude: number; longitude: number; rayonKm: number }[];
};
const LARGEUR = 1000;
const sansAccent = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const departementDe = (code: string) => (code.startsWith("97") ? code.slice(0, 3) : code.slice(0, 2));
const centre = (c: Commune) => {
  const a = c.contour.reduce((g, x) => (x.length > g.length ? x : g));
  return [a.reduce((s, p) => s + p[0], 0) / a.length, a.reduce((s, p) => s + p[1], 0) / a.length] as const;
};

/** La carte d'un département, commune par commune. */
export default function CarteCommunes({ secteurId, depart }: { secteurId: string; depart: { code: string; nom: string }[] }) {
  const router = useRouter();
  const [choix, setChoix] = useState(() => new Map(depart.map((c) => [c.code, c.nom])));
  const [departement, setDepartement] = useState(depart[0] ? departementDe(depart[0].code) : "");
  const [carte, setCarte] = useState<Carte | null>(null);
  const [recherche, setRecherche] = useState("");
  const [occupe, setOccupe] = useState<"carte" | "envoi" | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; texte: string } | null>(null);
  const [zoom, setZoom] = useState(1);

  async function charger(e: React.FormEvent) {
    e.preventDefault();
    setOccupe("carte");
    setMessage(null);
    const r = await envoyer<Carte>(`/api/reseau/carte?departement=${encodeURIComponent(departement.trim())}`, "GET");
    if ("erreur" in r) setMessage({ ok: false, texte: r.erreur });
    else {
      setCarte(r.valeur);
      setZoom(1);
    }
    setOccupe(null);
  }

  const dessin = useMemo(() => {
    if (!carte?.communes.length) return null;
    const points = carte.communes.flatMap((c) => c.contour.flat());
    const [x0, x1, y0, y1] = points.reduce((b, [x, y]) => [Math.min(b[0], x), Math.max(b[1], x), Math.min(b[2], y), Math.max(b[3], y)], [Infinity, -Infinity, Infinity, -Infinity]);
    const serre = Math.cos((((y0 + y1) / 2) * Math.PI) / 180);
    const echelle = LARGEUR / ((x1 - x0) * serre);
    const pos = (x: number, y: number) => `${((x - x0) * serre * echelle).toFixed(1)} ${((y1 - y) * echelle).toFixed(1)}`;
    const prises = new Map(carte.prises.filter((p) => p.secteurId !== secteurId).map((p) => [p.code, p.nom]));
    return {
      hauteur: (y1 - y0) * echelle,
      communes: carte.communes.map((c) => {
        const [lon, lat] = centre(c);
        const maison = carte.maison.find((m) => haversineKm(m.latitude, m.longitude, lat, lon) <= m.rayonKm);
        return { ...c, trace: c.contour.map((a) => `M${a.map(([x, y]) => pos(x, y)).join("L")}Z`).join(""), prisePar: prises.get(c.code) ?? maison?.nom ?? null };
      }),
    };
  }, [carte, secteurId]);

  const basculer = (c: { code: string; nom: string }) => {
    setMessage(null);
    setChoix((avant) => {
      const apres = new Map(avant);
      if (!apres.delete(c.code)) apres.set(c.code, c.nom);
      return apres;
    });
  };
  const cherche = sansAccent(recherche.trim());
  const trouvees = cherche.length < 2 ? [] : (dessin?.communes ?? []).filter((c) => sansAccent(c.nom).includes(cherche) || c.codesPostaux.some((p) => p.startsWith(cherche)));
  const libres = trouvees.filter((c) => !c.prisePar && !choix.has(c.code));
  const change = choix.size !== depart.length || depart.some((c) => !choix.has(c.code));

  async function enregistrer() {
    setOccupe("envoi");
    const r = await envoyer<{ nb: number }>(`/api/reseau/secteurs/${secteurId}/communes`, "PUT", { codes: [...choix.keys()] });
    setMessage("erreur" in r ? { ok: false, texte: r.erreur } : { ok: true, texte: `${r.valeur.nb} commune${r.valeur.nb > 1 ? "s" : ""} enregistrée${r.valeur.nb > 1 ? "s" : ""}.` });
    setOccupe(null);
    if ("valeur" in r) router.refresh();
  }

  return (
    <div className="flex flex-col gap-4">
      <form onSubmit={charger} className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-sm">Département<input className="bo-champ w-24" value={departement} onChange={(e) => setDepartement(e.target.value)} placeholder="31" maxLength={3} required /></label>
        <button className="bo-bouton min-h-9" disabled={occupe !== null}>{occupe === "carte" ? "Chargement…" : "Afficher la carte"}</button>
        {dessin && (
          <label className="flex min-w-48 flex-1 flex-col gap-1 text-sm">Chercher<input className="bo-champ" value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder="Nom ou code postal" /></label>
        )}
      </form>

      {trouvees.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {libres.length > 1 && <button type="button" className="bo-bouton border-[var(--accent)]" onClick={() => libres.forEach(basculer)}>Tout ajouter ({libres.length})</button>}
          {trouvees.slice(0, 40).map((c) => (
            <button key={c.code} type="button" className={`bo-bouton ${choix.has(c.code) ? "border-[var(--accent)] text-[var(--accent-clair)]" : ""}`} disabled={Boolean(c.prisePar)} onClick={() => basculer(c)}>
              {c.nom} {c.codesPostaux[0]}{c.prisePar ? ` · ${c.prisePar}` : choix.has(c.code) ? " ✓" : ""}
            </button>
          ))}
        </div>
      )}

      {dessin && (
        <div className="relative">
          <div className="max-h-[70vh] overflow-auto rounded-xl border border-[var(--border)] bg-[#0f0f15]">
            <svg viewBox={`0 0 ${LARGEUR} ${dessin.hauteur}`} style={{ width: `${zoom * 100}%`, display: "block" }} role="group" aria-label="Communes du département">
              {dessin.communes.map((c) => (
                <path
                  key={c.code}
                  d={c.trace}
                  onClick={c.prisePar ? undefined : () => basculer(c)}
                  fill={choix.has(c.code) ? "#7c3aed" : c.prisePar ? "#33333f" : "#1c1c27"}
                  stroke="#4b4b5c"
                  strokeWidth={0.7}
                  style={{ cursor: c.prisePar ? "not-allowed" : "pointer" }}
                >
                  <title>{`${c.nom} (${c.codesPostaux.join(", ")})${c.prisePar ? ` : déjà dans ${c.prisePar}` : ""}`}</title>
                </path>
              ))}
            </svg>
          </div>
          <div className="absolute right-3 top-3 flex gap-1">
            <button type="button" aria-label="Réduire" className="bo-bouton" onClick={() => setZoom((z) => Math.max(1, z / 1.5))}>−</button>
            <button type="button" aria-label="Agrandir" className="bo-bouton" onClick={() => setZoom((z) => Math.min(6, z * 1.5))}>+</button>
          </div>
          <p className="mt-2 text-xs text-[var(--muted)]">Violet : dans ce secteur. Gris clair : déjà dans un autre secteur, ou chez X Detailing.</p>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {[...choix].sort((a, b) => a[1].localeCompare(b[1])).map(([code, nom]) => (
          <button key={code} type="button" className="bo-bouton" aria-label={`Retirer ${nom}`} onClick={() => basculer({ code, nom })}>{nom} ×</button>
        ))}
        {choix.size === 0 && <p className="text-sm text-[var(--muted)]">Aucune commune choisie.</p>}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className={BOUTON} disabled={!change || occupe !== null} onClick={() => void enregistrer()}>{occupe === "envoi" ? "Enregistrement…" : `Enregistrer (${choix.size})`}</button>
        {message && <p role="status" className={`text-sm ${message.ok ? "text-[var(--success)]" : "text-[var(--danger)]"}`}>{message.texte}</p>}
      </div>
    </div>
  );
}
