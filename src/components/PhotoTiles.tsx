"use client";

import { useRef, useState } from "react";
import { libellePhoto, type AnglePhoto, type PhotoPrestation } from "@/lib/types";

// Prise de vue réelle : chaque tuile ouvre l'appareil photo du téléphone
// (`capture="environment"` vise la caméra arrière). L'image part vers le
// stockage privé, et l'angle n'est coché qu'une fois le dépôt confirmé par
// le serveur — seule source de vérité pour débloquer l'étape suivante.
//
// La vignette est servie par une route qui vérifie l'appelant, jamais par
// une URL publique : ces clichés montrent une plaque devant un domicile.
export default function PhotoTiles({
  photos,
  rdvId,
  etape,
  onPhoto,
  onEtiquette,
  disabled,
}: {
  photos: PhotoPrestation[];
  rdvId: string;
  etape: "avant" | "apres";
  onPhoto: (angle: AnglePhoto, fichier: File, libelle: string) => Promise<string | null>;
  /** Renomme une photo déjà prise. */
  onEtiquette: (angle: AnglePhoto, libelle: string) => Promise<string | null>;
  disabled?: boolean;
}) {
  const [enCours, setEnCours] = useState<AnglePhoto | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const champs = useRef<Partial<Record<AnglePhoto, HTMLInputElement | null>>>({});
  // Étiquettes en cours de saisie. Les emplacements ne décrivent plus un
  // cadrage imposé : c'est ce texte qui dit ce que montre la photo, et sans
  // lui un cliché ne prouve rien en cas de litige.
  const [etiquettes, setEtiquettes] = useState<Partial<Record<AnglePhoto, string>>>({});

  async function envoyer(angle: AnglePhoto, fichier: File | undefined) {
    if (!fichier) return;
    setErreur(null);
    setEnCours(angle);
    const message = await onPhoto(angle, fichier, etiquettes[angle] ?? "");
    if (message) setErreur(message);
    setEnCours(null);
    // On vide le champ : reprendre le même fichier doit redéclencher l'envoi.
    const champ = champs.current[angle];
    if (champ) champ.value = "";
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-2 gap-2">
        {photos.map((photo) => {
          const occupe = disabled || enCours !== null;
          return (
            <div
              key={photo.angle}
              className={`rounded-md border p-3 flex flex-col items-center gap-2 text-center ${
                photo.prise
                  ? "border-[var(--success)] bg-[var(--surface-2)]"
                  : "border-[var(--border)] bg-[var(--surface)]"
              }`}
            >
              {photo.prise && photo.chemin ? (
                /* eslint-disable-next-line @next/next/no-img-element -- flux privé, pas d'optimisation possible */
                <img
                  src={`/api/photos/${rdvId}/${etape}/${photo.angle.toLowerCase()}`}
                  alt={`${libellePhoto(photo)} — ${etape === "avant" ? "avant" : "après"} prestation`}
                  className="h-20 w-full rounded object-cover"
                />
              ) : (
                <span className="text-2xl">{photo.prise ? "✅" : "📷"}</span>
              )}

              {/* Modifiable à tout moment : l'opérateur choisit ce qu'il
                  photographie, et dit ensuite ce que c'est. */}
              <input
                value={etiquettes[photo.angle] ?? libellePhoto(photo)}
                onChange={(e) => setEtiquettes((p) => ({ ...p, [photo.angle]: e.target.value }))}
                onBlur={async (e) => {
                  const valeur = e.target.value.trim();
                  if (!photo.prise || valeur === libellePhoto(photo) || valeur.length < 2) return;
                  const message = await onEtiquette(photo.angle, valeur);
                  if (message) setErreur(message);
                }}
                disabled={disabled}
                maxLength={60}
                aria-label="Ce que montre la photo"
                className="w-full rounded border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-center text-xs font-medium disabled:opacity-60"
              />

              <label
                className={`rounded-md px-2 py-1 text-xs font-medium transition ${
                  occupe
                    ? "bg-[var(--surface-2)] text-[var(--chrome)]/50"
                    : "cursor-pointer bg-[var(--accent)] hover:bg-[var(--accent-2)]"
                }`}
              >
                {enCours === photo.angle ? "Envoi…" : photo.prise ? "Reprendre" : "Prendre la photo"}
                <input
                  ref={(el) => {
                    champs.current[photo.angle] = el;
                  }}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  disabled={occupe}
                  onChange={(e) => envoyer(photo.angle, e.target.files?.[0])}
                />
              </label>
            </div>
          );
        })}
      </div>

      {erreur && (
        <p className="text-xs text-[var(--danger)]" role="alert">
          {erreur}
        </p>
      )}
    </div>
  );
}
