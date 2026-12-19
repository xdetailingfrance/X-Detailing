// Estimation de trajet routier à partir de coordonnées GPS.
// MVP : formule haversine + vitesse moyenne urbaine. À remplacer en Phase 4
// par un vrai service cartographique (matrices de temps, trafic réel — section 32).

const RAYON_TERRE_KM = 6371;
const VITESSE_MOYENNE_KMH = 28;
const TEMPS_TAMPON_MINUTES = 5; // stationnement, installation matériel, etc.

export function haversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const rLat1 = (lat1 * Math.PI) / 180;
  const rLat2 = (lat2 * Math.PI) / 180;

    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(rLat1) * Math.cos(rLat2) * Math.sin(dLng / 2) ** 2;
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

    return RAYON_TERRE_KM * c;
}

export function estimerTrajetMinutes(distanceKm: number): number {
  return (distanceKm / VITESSE_MOYENNE_KMH) * 60 + TEMPS_TAMPON_MINUTES;
}

// Géocodage d'une adresse française via la Base Adresse Nationale
// (api-adresse.data.gouv.fr : publique, gratuite, sans clé). Nécessaire au
// moteur d'affectation pour les adresses saisies sans coordonnées. Renvoie
// null si l'adresse est introuvable ou le service injoignable.
export async function geocoderAdresse(
  adresse: string,
  ville: string,
  codePostal?: string | null,
  /** Point de référence : à requête équivalente, l'adresse la plus proche gagne. */
  proximite?: { latitude: number; longitude: number }
): Promise<{ latitude: number; longitude: number } | null> {
  const q = [adresse, codePostal, ville].filter(Boolean).join(" ");
  const biais = proximite ? `&lat=${proximite.latitude}&lon=${proximite.longitude}` : "";
  try {
    const res = await fetch(`https://api-adresse.data.gouv.fr/search/?q=${encodeURIComponent(q)}&limit=1${biais}`, {
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const [longitude, latitude] = data.features?.[0]?.geometry?.coordinates ?? [];
    return typeof latitude === "number" && typeof longitude === "number" ? { latitude, longitude } : null;
  } catch {
    return null;
  }
}

export type AdresseProposee = { adresse: string; codePostal: string; ville: string };

/** Adresses proposées pendant la saisie ; null si le service ne répond pas. */
export async function proposerAdresses(q: string, proximite: { latitude: number; longitude: number }): Promise<AdresseProposee[] | null> {
  try {
    const res = await fetch(
      `https://api-adresse.data.gouv.fr/search/?q=${encodeURIComponent(q)}&limit=20&autocomplete=1&lat=${proximite.latitude}&lon=${proximite.longitude}`,
      { signal: AbortSignal.timeout(3000) }
    );
    if (!res.ok) return null;
    const { features } = (await res.json()) as { features?: { geometry?: { coordinates?: [number, number] }; properties?: { type?: string; name?: string; postcode?: string; city?: string } }[] };
    // Une ville seule ne suffit pas pour trouver la voiture.
    const trouvees = (features ?? []).flatMap(({ geometry, properties: p }) => {
      if (!p?.name || !p.postcode || !p.city || p.type === "municipality") return [];
      const [lon, lat] = geometry?.coordinates ?? [NaN, NaN];
      // `lat`/`lon` ne font que pondérer : sur un début de rue, une homonyme à
      // l'autre bout du pays passait devant. La région d'abord (un degré).
      const proche = Math.abs(lat - proximite.latitude) < 1 && Math.abs(lon - proximite.longitude) < 1;
      return [{ proche, adresse: { adresse: p.name, codePostal: p.postcode, ville: p.city } }];
    });
    return [...trouvees.filter((t) => t.proche), ...trouvees.filter((t) => !t.proche)].slice(0, 5).map((t) => t.adresse);
  } catch {
    return null;
  }
}

/**
 * Itinéraire routier réel entre deux points, via la Géoplateforme IGN
 * (data.geopf.fr : service public français, gratuit, sans clé).
 *
 * Remplace l'estimation à vol d'oiseau là où la précision compte — l'heure
 * d'arrivée annoncée au client pendant que son opérateur roule. Un détour par
 * la rocade ne se devine pas avec un rayon et une vitesse moyenne.
 *
 * `optimization=fastest` : l'itinéraire qu'un conducteur suit réellement, qui
 * n'est pas le plus court. Renvoie null si le service ne répond pas ;
 * l'appelant retombe alors sur l'estimation géométrique plutôt que de ne rien
 * afficher.
 */
export async function itineraireRoutier(
  departLat: number,
  departLng: number,
  arriveeLat: number,
  arriveeLng: number,
): Promise<{ distanceKm: number; minutes: number; trace: [number, number][] } | null> {
  const url = new URL("https://data.geopf.fr/navigation/itineraire");
  // `bdtopo-valhalla` : moteur publié par l'IGN. L'ancien `bdtopo-osrm` a été
  // retiré du service et renvoie désormais une erreur — ce qui, silencieusement,
  // ramenait chaque estimation au calcul à vol d'oiseau.
  url.searchParams.set("resource", "bdtopo-valhalla");
  url.searchParams.set("start", `${departLng},${departLat}`);
  url.searchParams.set("end", `${arriveeLng},${arriveeLat}`);
  url.searchParams.set("profile", "car");
  url.searchParams.set("optimization", "fastest");
  url.searchParams.set("getSteps", "false");
  url.searchParams.set("distanceUnit", "kilometer");
  url.searchParams.set("timeUnit", "minute");

  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
    const data = (await res.json().catch(() => null)) as
      | { distance?: number; duration?: number; geometry?: { coordinates?: [number, number][] }; error?: { message?: string } }
      | null;

    if (!res.ok || typeof data?.distance !== "number" || typeof data.duration !== "number") {
      /*
       * Tracé, jamais tu : l'appelant retombe sur l'estimation géométrique, et
       * sans cette ligne la dégradation est invisible. Le service a déjà changé
       * de moteur une fois — l'ancien identifiant de ressource a été retiré, et
       * chaque trajet repartait au vol d'oiseau sans que rien ne le signale.
       */
      console.warn(
        `[itineraire] Géoplateforme indisponible : ${data?.error?.message ?? `HTTP ${res.status}`}`,
      );
      return null;
    }
    return { distanceKm: Math.round(data.distance * 10) / 10, minutes: Math.round(data.duration), trace: data.geometry?.coordinates ?? [] };
  } catch (erreur) {
    console.warn(`[itineraire] appel impossible : ${erreur instanceof Error ? erreur.message : erreur}`);
    return null;
  }
}
