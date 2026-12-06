"use client";

import { useRef, useState } from "react";
import { libellePhoto, type PhotoPrestation } from "@/lib/types";

/**
 * Photos d'une étape : une liste libre, pas des cases à remplir.
 *
 * Il y avait quatre emplacements imposés — avant, arrière, côté gauche,
 * côté droit — et il fallait les quatre pour avancer. L'opérateur voulait
 * photographier ce qui comptait sur CE véhicule, et restait bloqué quand
 * les photos étaient impossibles.
 *
 * Désormais : autant de photos qu'il veut, une étiquette sur chacune, la
 * possibilité d'en retirer une ratée, et aucune n'est exigée pour
 * continuer.
 *
 * Les vignettes sont servies par une route qui vérifie l'appelant, jamais
 * par une URL publique : ces clichés montrent une plaque devant un
 * domicile.
 */
export default function PhotoTiles({
  photos,
  rdvId,
  etape,
  onPhoto,
  onEtiquette,
  onSupprimer,
  disabled,
}: {
  photos: PhotoPrestation[];
  rdvId: string;
  etape: "avant" | "apres";
  onPhoto: (fichier: File, libelle: string) => Promise<string | null>;
  onEtiquette: (cle: string, libelle: string) => Promise<string | null>;
  onSupprimer: (cle: string) => Promise<string | null>;
  disabled?: boolean;
}) {
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [libelleNouvelle, setLibelleNouvelle] = useState("");
  const [brouillons, setBrouillons] = useState<Record<string, string>>({});
  const champ = useRef<HTMLInputElement | null>(null);

  async function envoyer(fichier: File | undefined) {
    if (!fichier) return;
    setErreur(null);
    setEnCours(true);
    const message = await onPhoto(fichier, libelleNouvelle);
    setEnCours(false);
    if (message) setErreur(message);
    else setLibelleNouvelle("");
    // On vide le champ : reprendre le même fichier doit redéclencher l'envoi.
    if (champ.current) champ.current.value = "";
  }

  return (
    <div className="flex flex-col gap-3">
      {photos.length > 0 && (
        <div className="grid grid-cols-2 gap-2">
          {photos.map((photo, rang) => (
            <div
              key={photo.cle}
              className="flex flex-col gap-1 rounded-md border border-[var(--success)] bg-[var(--surface-2)] p-2"
            >
              {photo.chemin ? (
                /* eslint-disable-next-line @next/next/no-img-element -- flux privé, pas d'optimisation possible */
                <img
                  src={`/api/photos/${rdvId}/${etape}/${photo.cle}`}
                  alt={libellePhoto(photo, rang)}
                  className="h-24 w-full rounded object-cover"
                />
              ) : (
                <span className="flex h-24 items-center justify-center text-2xl">✅</span>
              )}
              <input
                value={brouillons[photo.cle] ?? libellePhoto(photo, rang)}
                onChange={(e) => setBrouillons((b) => ({ ...b, [photo.cle]: e.target.value }))}
                onBlur={async (e) => {
                  const valeur = e.target.value.trim();
                  if (valeur.length < 2 || valeur === libellePhoto(photo, rang)) return;
                  const message = await onEtiquette(photo.cle, valeur);
                  if (message) setErreur(message);
                }}
                disabled={disabled || enCours}
                maxLength={60}
                aria-label="Ce que montre la photo"
                className="w-full rounded border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-center text-xs"
              />
              <button
                type="button"
                onClick={async () => {
                  setErreur(null);
                  const message = await onSupprimer(photo.cle);
                  if (message) setErreur(message);
                }}
                disabled={disabled || enCours}
                className="text-[11px] text-[var(--muted)] underline disabled:opacity-50"
              >
                Retirer
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-col gap-2 rounded-md border border-dashed border-[var(--border)] p-3">
        <input
          value={libelleNouvelle}
          onChange={(e) => setLibelleNouvelle(e.target.value)}
          placeholder="Ce que montre la photo (facultatif)"
          disabled={disabled || enCours}
          maxLength={60}
          className="rounded border border-[var(--border)] bg-[var(--surface-2)] px-2 py-2 text-sm"
        />
        <label
          className={`self-start rounded-md px-4 py-2 text-sm font-medium transition ${
            disabled || enCours
              ? "bg-[var(--surface-2)] text-[var(--muted)]"
              : "cursor-pointer bg-[var(--accent)] hover:bg-[var(--accent-2)]"
          }`}
        >
          {enCours ? "Envoi…" : photos.length === 0 ? "📷 Prendre une photo" : "📷 Ajouter une photo"}
          <input
            ref={champ}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            disabled={disabled || enCours}
            onChange={(e) => envoyer(e.target.files?.[0])}
          />
        </label>
        <p className="text-xs text-[var(--muted)]">
          Autant de photos que vous voulez, et aucune n&apos;est obligatoire pour continuer.
        </p>
      </div>

      {erreur && (
        <p className="text-xs text-[var(--danger)]" role="alert">
          {erreur}
        </p>
      )}
    </div>
  );
}
