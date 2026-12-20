import { NextResponse } from "next/server";
import { terrainMaison } from "@/lib/bareme";
import { db } from "@/lib/db";
import { gardeDirection } from "@/lib/direction";

type Anneau = [number, number][];
type Geometrie = { type: "Polygon"; coordinates: Anneau[] } | { type: "MultiPolygon"; coordinates: Anneau[][] };
type Commune = { code: string; nom: string; codesPostaux: string[]; contour: Anneau[] };

const enMemoire = new Map<string, Commune[]>();

/** Environ 300 m de précision : de quoi choisir une commune, dix fois moins lourd. */
function alleger(anneau: Anneau): Anneau {
  const garde: Anneau = [];
  for (const [x, y] of anneau) {
    const p = garde.at(-1);
    if (!p || Math.hypot(x - p[0], y - p[1]) > 0.003) garde.push([Math.round(x * 1e4) / 1e4, Math.round(y * 1e4) / 1e4]);
  }
  return garde.length >= 4 ? garde : anneau;
}

/** Les communes d'un département, leurs contours, et celles déjà prises. */
export async function GET(request: Request) {
  const { refus } = await gardeDirection("reseau");
  if (refus) return refus;
  const departement = (new URL(request.url).searchParams.get("departement") ?? "").toUpperCase();
  if (!/^(\d{2}|2[AB]|97\d)$/.test(departement)) return NextResponse.json({ error: "Numéro de département invalide." }, { status: 400 });
  let communes = enMemoire.get(departement);
  if (!communes) {
    try {
      const res = await fetch(`https://geo.api.gouv.fr/departements/${departement}/communes?fields=code,nom,codesPostaux&format=geojson&geometry=contour`, { signal: AbortSignal.timeout(12000) });
      if (!res.ok) throw new Error(String(res.status));
      const { features } = (await res.json()) as { features: { properties: Omit<Commune, "contour">; geometry: Geometrie | null }[] };
      communes = features.flatMap(({ properties: p, geometry: g }) =>
        g ? [{ code: p.code, nom: p.nom, codesPostaux: p.codesPostaux ?? [], contour: (g.type === "Polygon" ? [g.coordinates[0]] : g.coordinates.map((c) => c[0])).map(alleger) }] : []
      );
      if (enMemoire.size > 6) enMemoire.clear();
      enMemoire.set(departement, communes);
    } catch {
      return NextResponse.json({ error: "La carte officielle des communes ne répond pas. Réessayez." }, { status: 503 });
    }
  }
  const [prises, maison] = await Promise.all([
    db.secteurCommune.findMany({ select: { codeInsee: true, secteurId: true, secteur: { select: { nom: true } } } }),
    terrainMaison(),
  ]);
  return NextResponse.json({ communes, prises: prises.map((p) => ({ code: p.codeInsee, secteurId: p.secteurId, nom: p.secteur.nom })), maison });
}
