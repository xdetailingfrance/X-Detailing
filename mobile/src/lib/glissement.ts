import { useEffect, useRef, useState } from "react";
import type { Point } from "@/lib/types";

const DUREE_MS = 6000;
const PAS_MS = 80;

/** Mètres, à plat : suffisant à l'échelle d'une rue. */
const ecart = (a: Point, b: Point) =>
  Math.hypot((b.latitude - a.latitude) * 111320, (b.longitude - a.longitude) * 111320 * Math.cos((a.latitude * Math.PI) / 180));
const plusProche = (points: Point[], p: Point) => points.reduce((rang, q, i) => (ecart(q, p) < ecart(points[rang]!, p) ? i : rang), 0);

function capVers(a: Point, b: Point) {
  const est = (b.longitude - a.longitude) * Math.cos((a.latitude * Math.PI) / 180);
  return (Math.atan2(est, b.latitude - a.latitude) * 180) / Math.PI;
}

/** Le point atteint après `metres` sur le chemin, et ce qu'il en reste. */
function avancer(chemin: Point[], metres: number) {
  let reste = metres;
  for (let i = 0; i < chemin.length - 1; i++) {
    const a = chemin[i]!;
    const b = chemin[i + 1]!;
    const d = ecart(a, b);
    if (reste < d) {
      const t = reste / d;
      const point = { latitude: a.latitude + (b.latitude - a.latitude) * t, longitude: a.longitude + (b.longitude - a.longitude) * t };
      return { point, suite: chemin.slice(i + 1) };
    }
    reste -= d;
  }
  return { point: chemin.at(-1)!, suite: [] as Point[] };
}

/**
 * Le camion ne saute pas d'un relevé à l'autre : il suit la route affichée
 * jusqu'à la position reçue. Il n'invente rien au-delà de cette position.
 */
export function useGlissement(cible: Point | null, trace: [number, number][]) {
  const [vue, setVue] = useState<{ point: Point; cap: number; reste: Point[] } | null>(null);
  const memoire = useRef<{ point: Point; cap: number; route: Point[] } | null>(null);
  const cle = cible ? `${cible.latitude},${cible.longitude},${trace.length}` : null;

  useEffect(() => {
    if (!cible) return;
    const route = trace.map(([longitude, latitude]) => ({ latitude, longitude }));
    const avant = memoire.current;
    let chemin = [cible];
    if (avant) {
      const de = plusProche(avant.route, avant.point);
      const a = plusProche(avant.route, cible);
      chemin = [avant.point, ...(avant.route.length && a > de ? avant.route.slice(de + 1, a) : []), cible];
    }
    const longueur = chemin.slice(1).reduce((t, p, i) => t + ecart(chemin[i]!, p), 0);
    const debut = Date.now();
    // Un bond de plus de 3 km n'est pas un trajet suivi : on s'y place.
    const immediat = longueur < 2 || longueur > 3000;
    const image = () => {
      const part = immediat ? 1 : Math.min(1, (Date.now() - debut) / DUREE_MS);
      const { point, suite } = avancer(chemin, longueur * part);
      const reste = [point, ...suite, ...route];
      const devant = reste.find((p) => ecart(point, p) > 12);
      const cap = devant ? capVers(point, devant) : (memoire.current?.cap ?? 0);
      memoire.current = { point, cap, route };
      setVue({ point, cap, reste });
      if (part === 1) clearInterval(minuterie);
    };
    const minuterie = setInterval(image, PAS_MS);
    return () => clearInterval(minuterie);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `cle` résume la position et la route
  }, [cle]);

  return cible ? vue : null;
}
