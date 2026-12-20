import { randomBytes } from "node:crypto";
import { put } from "@vercel/blob";
import { db } from "@/lib/db";
import { stockagePhotosConfigure } from "@/lib/photos";

/** L'hébergement refuse un envoi au-delà de 4,5 Mo. */
export const TAILLE_MAX_ASSURANCE = 4 * 1024 * 1024;
const TYPES: Record<string, string> = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

/** Attestation RC pro : stockage privé, lisible par la direction seulement. */
export async function deposerAssurance(licencieId: string, fichier: File, expireLe: string): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(expireLe) || new Date(expireLe) < new Date()) return { ok: false, error: "Indiquez la date de fin de l'assurance, à venir." };
  if (!TYPES[fichier.type]) return { ok: false, error: "Envoyez un PDF ou une photo." };
  if (fichier.size > TAILLE_MAX_ASSURANCE) return { ok: false, error: "Fichier trop lourd (4 Mo maximum)." };
  if (!stockagePhotosConfigure()) return { ok: false, error: "Le dépôt de fichiers est indisponible pour le moment." };
  const chemin = `licences/${licencieId}/${randomBytes(6).toString("hex")}.${TYPES[fichier.type]}`;
  await put(chemin, fichier, { access: "private", contentType: fichier.type, addRandomSuffix: false });
  await db.licencie.update({ where: { id: licencieId }, data: { assuranceChemin: chemin, assuranceExpireLe: new Date(expireLe) } });
  return { ok: true };
}
