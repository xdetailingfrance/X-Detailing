import { get, put } from "@vercel/blob";

/**
 * Photos de prestation — dépôt et lecture.
 *
 * Le stockage est privé : une photo de véhicule montre une plaque
 * d'immatriculation, souvent devant un domicile. Elle n'est donc jamais
 * accessible par son URL, et seule une route qui vérifie l'appelant peut la
 * servir.
 *
 * Sans jeton configuré, le dépôt échoue bruyamment plutôt que de laisser
 * l'opérateur croire que ses photos sont conservées.
 */

export type EtapePhoto = "avant" | "apres";

const TAILLE_MAX = 8 * 1024 * 1024; // 8 Mo : une photo de téléphone compressée
const TYPES_ACCEPTES = ["image/jpeg", "image/png", "image/webp", "image/heic"];

export function stockagePhotosConfigure() {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN);
}

/** Emplacement déterministe : un angle ne peut avoir qu'une photo par étape. */
/** La clé n'a pas de sens métier : c'est un identifiant de fichier. */
export function cheminPhoto(rdvId: string, etape: EtapePhoto, cle: string) {
  return `rendez-vous/${rdvId}/${etape}/${cle.toLowerCase()}.jpg`;
}

/** Clé d'une nouvelle photo : courte, unique, sans ambiguïté d'URL. */
export function nouvelleClePhoto() {
  return `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

export type DepotPhoto = { ok: true; chemin: string } | { ok: false; error: string };

export async function deposerPhoto(
  rdvId: string,
  etape: EtapePhoto,
  cle: string,
  fichier: File,
): Promise<DepotPhoto> {
  if (!stockagePhotosConfigure()) {
    return { ok: false, error: "Stockage des photos non configuré (BLOB_READ_WRITE_TOKEN)." };
  }
  if (fichier.size === 0) return { ok: false, error: "Fichier vide." };
  if (fichier.size > TAILLE_MAX) {
    return { ok: false, error: `Photo trop lourde (${Math.round(fichier.size / 1024 / 1024)} Mo, maximum 8 Mo).` };
  }
  if (!TYPES_ACCEPTES.includes(fichier.type)) {
    return { ok: false, error: `Format non accepté (${fichier.type || "inconnu"}).` };
  }

  const chemin = cheminPhoto(rdvId, etape, cle);
  // `addRandomSuffix: false` : reprendre une photo écrase la précédente, au
  // lieu d'accumuler des clichés orphelins que plus rien ne référence.
  await put(chemin, fichier, {
    access: "private",
    contentType: fichier.type,
    addRandomSuffix: false,
    allowOverwrite: true,
  });
  return { ok: true, chemin };
}

/** Flux de lecture d'une photo. L'appelant a déjà vérifié le droit d'accès. */
export async function lirePhoto(chemin: string) {
  if (!stockagePhotosConfigure()) return null;
  try {
    return await get(chemin, { access: "private" });
  } catch {
    return null;
  }
}

/* ── Pièces comptables ──────────────────────────────────────────────────
 *
 * Les factures fournisseurs arrivent de l'extérieur : un PDF ou une photo
 * du ticket. Même stockage privé que les photos de prestation — une
 * facture porte le nom du fournisseur, des montants, parfois un IBAN.
 */

const TAILLE_MAX_PIECE = 15 * 1024 * 1024;
const TYPES_PIECE = ["application/pdf", "image/jpeg", "image/png", "image/webp", "image/heic"];

export function cheminPieceComptable(id: string, extension: string) {
  return `comptabilite/${id}.${extension}`;
}

export async function deposerPieceComptable(id: string, fichier: File): Promise<DepotPhoto> {
  if (!stockagePhotosConfigure()) {
    return { ok: false, error: "Stockage non configuré (BLOB_READ_WRITE_TOKEN)." };
  }
  if (fichier.size === 0) return { ok: false, error: "Fichier vide." };
  if (fichier.size > TAILLE_MAX_PIECE) {
    return { ok: false, error: `Fichier trop lourd (${Math.round(fichier.size / 1024 / 1024)} Mo, maximum 15 Mo).` };
  }
  if (!TYPES_PIECE.includes(fichier.type)) {
    return { ok: false, error: `Format non accepté (${fichier.type || "inconnu"}). PDF ou image.` };
  }

  const extension = fichier.type === "application/pdf" ? "pdf" : fichier.type.split("/")[1] || "bin";
  const chemin = cheminPieceComptable(id, extension);
  await put(chemin, fichier, { access: "private", contentType: fichier.type, addRandomSuffix: false });
  return { ok: true, chemin };
}

/**
 * Octets d'une pièce comptable, ou null si elle a disparu du stockage.
 *
 * Renvoyer null plutôt que lever : une pièce manquante ne doit pas faire
 * échouer l'export de tout un mois, elle est signalée dans le récapitulatif.
 */
export async function lirePieceComptable(chemin: string): Promise<Uint8Array | null> {
  if (!stockagePhotosConfigure()) return null;
  try {
    const resultat = await get(chemin, { access: "private" });
    if (!resultat?.stream) return null;
    const reponse = new Response(resultat.stream as ReadableStream);
    return new Uint8Array(await reponse.arrayBuffer());
  } catch {
    return null;
  }
}
