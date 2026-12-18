import { Platform } from "react-native";
import { effacerJeton, lireJeton } from "@/lib/stockage";

/** Sur le web (développement), l'API est servie à la même adresse. */
export const BASE = Platform.OS === "web" ? "" : (process.env.EXPO_PUBLIC_API_URL ?? "https://www.xdetailing.fr");
const DELAI_MS = 20000;

export class ErreurApi extends Error {
  constructor(message: string, readonly statut: number, readonly corps: Record<string, unknown> = {}) {
    super(message);
  }
}

// Prévient la session qu'un jeton n'est plus accepté (compte désactivé, mot
// de passe changé, trente jours écoulés).
let surExpiration: (() => void) | null = null;
export const ecouterExpiration = (f: (() => void) | null) => {
  surExpiration = f;
};

export async function entetes(): Promise<Record<string, string>> {
  const jeton = await lireJeton();
  return jeton ? { Authorization: `Bearer ${jeton}` } : {};
}

async function lireReponse(statut: number, texte: string, avecSession: boolean) {
  let corps: Record<string, unknown> = {};
  try {
    corps = texte ? JSON.parse(texte) : {};
  } catch {
    // Une page HTML au lieu de JSON : panne ou portail Wi-Fi.
    if (statut < 400) throw new ErreurApi("Réponse inattendue du serveur.", statut);
  }
  if (statut === 401 && avecSession) {
    await effacerJeton();
    surExpiration?.();
  }
  if (statut >= 400) {
    throw new ErreurApi(typeof corps.error === "string" ? corps.error : `Le serveur a répondu une erreur (${statut}).`, statut, corps);
  }
  return corps;
}

export async function api<T>(chemin: string, options: { methode?: string; corps?: unknown; sansSession?: boolean } = {}): Promise<T> {
  const arret = new AbortController();
  const minuterie = setTimeout(() => arret.abort(), DELAI_MS);
  let reponse: Response;
  let texte: string;
  try {
    reponse = await fetch(`${BASE}${chemin}`, {
      method: options.methode ?? (options.corps === undefined ? "GET" : "POST"),
      headers: {
        Accept: "application/json",
        ...(options.corps === undefined ? {} : { "Content-Type": "application/json" }),
        ...(options.sansSession ? {} : await entetes()),
      },
      body: options.corps === undefined ? undefined : JSON.stringify(options.corps),
      signal: arret.signal,
      // Le jeton fait foi : aucun cookie du site ne doit s'y mêler.
      credentials: "omit",
    });
    texte = await reponse.text();
  } catch {
    throw new ErreurApi("Pas de connexion. Vérifiez le réseau et réessayez.", 0);
  } finally {
    clearTimeout(minuterie);
  }
  return (await lireReponse(reponse.status, texte, !options.sansSession)) as T;
}

/**
 * Dépôt d'une photo. XMLHttpRequest et non fetch : c'est lui qui sait lire
 * un fichier du téléphone dans un formulaire, sur iOS comme sur Android.
 */
export async function envoyerPhoto(rdvId: string, etape: "avant" | "apres", photo: { uri: string; libelle: string }) {
  const formulaire = new FormData();
  formulaire.append("etape", etape);
  formulaire.append("libelle", photo.libelle);
  if (Platform.OS === "web") {
    formulaire.append("fichier", await (await fetch(photo.uri)).blob(), "photo.jpg");
  } else {
    formulaire.append("fichier", { uri: photo.uri, name: "photo.jpg", type: "image/jpeg" } as unknown as Blob);
  }
  const enTetes = await entetes();
  const { statut, texte } = await new Promise<{ statut: number; texte: string }>((resolve, reject) => {
    const requete = new XMLHttpRequest();
    const echec = () => reject(new ErreurApi(`La photo « ${photo.libelle} » n'est pas partie. Vérifiez le réseau.`, 0));
    requete.open("POST", `${BASE}/api/operateur/rendez-vous/${rdvId}/photo`);
    for (const [cle, valeur] of Object.entries(enTetes)) requete.setRequestHeader(cle, valeur);
    requete.timeout = 60000;
    requete.onload = () => resolve({ statut: requete.status, texte: requete.responseText });
    requete.onerror = echec;
    requete.ontimeout = echec;
    requete.send(formulaire);
  });
  return lireReponse(statut, texte, true);
}
