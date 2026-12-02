import { formatParis } from "@/lib/heure";
import { libellePhoto, type PhotoPrestation } from "@/lib/types";

/**
 * Le relevé de terrain, vu depuis le back-office.
 *
 * Les photos avant et après et les signatures existaient déjà, prises par
 * l'opérateur et visibles par le client sur sa page de suivi — mais pas par
 * la direction, qui n'avait aucun moyen de contrôler le travail ni de
 * trancher une contestation sans redemander les images.
 *
 * Les images sont servies par la route protégée : le stockage reste privé,
 * et seuls OWNER et RESPONSABLE y accèdent. Un commercial ou un comptable
 * n'a rien à faire dans les photos du véhicule d'un client.
 */
function Galerie({
  titre,
  photos,
  rdvId,
  etape,
}: {
  titre: string;
  photos: PhotoPrestation[];
  rdvId: string;
  etape: "avant" | "apres";
}) {
  const prises = photos.filter((p) => p.prise && p.chemin);
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">
        {titre} · {prises.length}/{photos.length}
      </p>
      {prises.length === 0 ? (
        <p className="mt-2 text-sm text-[var(--muted)]">Aucune photo prise.</p>
      ) : (
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {prises.map((photo) => (
            <figure key={photo.angle} className="flex flex-col gap-1">
              {/* Ouvre l'image en grand : une rayure contestée ne se juge pas
                  sur une vignette. */}
              <a
                href={`/api/photos/${rdvId}/${etape}/${photo.angle.toLowerCase()}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- flux privé, pas d'optimisation possible */}
                <img
                  src={`/api/photos/${rdvId}/${etape}/${photo.angle.toLowerCase()}`}
                  alt={`${libellePhoto(photo)} — ${titre.toLowerCase()}`}
                  className="aspect-[4/3] w-full rounded-lg border border-[var(--border)] object-cover transition hover:border-[var(--accent)]"
                />
              </a>
              <figcaption className="text-xs text-[var(--muted)]">
                {libellePhoto(photo)}
                {photo.prisAt && (
                  <span className="block tabular-nums">
                    {formatParis(photo.prisAt, { hour: "2-digit", minute: "2-digit" })}
                  </span>
                )}
              </figcaption>
            </figure>
          ))}
        </div>
      )}
    </div>
  );
}

export default function ReleveIntervention({
  rdvId,
  photosAvant,
  photosApres,
  signatureControleDataUrl,
  signatureControleAt,
  signatureFinDataUrl,
  signatureFinAt,
}: {
  rdvId: string;
  photosAvant: PhotoPrestation[];
  photosApres: PhotoPrestation[];
  signatureControleDataUrl: string | null;
  signatureControleAt: Date | null;
  signatureFinDataUrl: string | null;
  signatureFinAt: Date | null;
}) {
  const rien =
    !photosAvant.some((p) => p.prise) &&
    !photosApres.some((p) => p.prise) &&
    !signatureControleDataUrl &&
    !signatureFinDataUrl;

  return (
    <section className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4">
      <h2 className="font-medium">Relevé de l&apos;intervention</h2>
      {rien ? (
        <p className="mt-2 text-sm text-[var(--muted)]">
          Rien n&apos;a encore été relevé sur le terrain. Un dossier clôturé sans photo ni signature ne
          prouve pas l&apos;état du véhicule en cas de contestation.
        </p>
      ) : (
        <div className="mt-4 flex flex-col gap-5">
          <Galerie titre="Avant" photos={photosAvant} rdvId={rdvId} etape="avant" />
          <Galerie titre="Après" photos={photosApres} rdvId={rdvId} etape="apres" />

          {(signatureControleDataUrl || signatureFinDataUrl) && (
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">
                Signatures du client
              </p>
              <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {[
                  { titre: "Contrôle à l'arrivée", url: signatureControleDataUrl, a: signatureControleAt },
                  { titre: "Fin de prestation", url: signatureFinDataUrl, a: signatureFinAt },
                ]
                  .filter((s) => s.url)
                  .map((s) => (
                    <figure key={s.titre} className="flex flex-col gap-1">
                      {/* Fond clair imposé : la signature est tracée en noir,
                          elle disparaîtrait sur l'anthracite du back-office. */}
                      {/* eslint-disable-next-line @next/next/no-img-element -- data URL, pas de fichier à optimiser */}
                      <img
                        src={s.url!}
                        alt={`Signature — ${s.titre.toLowerCase()}`}
                        className="h-24 w-full rounded-lg border border-[var(--border)] bg-white object-contain p-1"
                      />
                      <figcaption className="text-xs text-[var(--muted)]">
                        {s.titre}
                        {s.a && (
                          <span className="block tabular-nums">
                            {formatParis(s.a, { dateStyle: "short", timeStyle: "short" })}
                          </span>
                        )}
                      </figcaption>
                    </figure>
                  ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
