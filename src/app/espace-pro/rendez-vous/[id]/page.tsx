import Link from "next/link";
import Image from "next/image";
import { notFound, redirect } from "next/navigation";
import { contextePro, contratApplicable, rendezVousPro, reglementFacture } from "@/lib/espacePro";
import { aLaPermissionPro } from "@/lib/permissions";
import { euros, modificationLibre, penaliteAnnulation, ventilerHt } from "@/lib/pro";
import { dureeLisible, formatParis, libelleDateHeure } from "@/lib/heure";
import { Carte, EtatPaiement, EtatRdv, Prix, Rubrique, Titre } from "@/components/pro/ui";
import ActionsRdvPro from "./ActionsRdvPro";

/**
 * La fiche d'un rendez-vous.
 *
 * Un identifiant qui n'appartient pas à la société ne donne pas « interdit »
 * mais « introuvable » : confirmer l'existence serait déjà renseigner.
 */
export default async function FicheRdvPro({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await contextePro();
  if (!ctx) return null;
  if (ctx.role !== "DIRECTION" && !aLaPermissionPro(ctx.role, "planning")) redirect("/espace-pro/factures");

  const { id } = await params;
  const rdv = await rendezVousPro(ctx, id);
  if (!rdv) notFound();

  const contrat = await contratApplicable(ctx.entrepriseId);
  const taux = rdv.tauxTva != null ? Number(rdv.tauxTva) : (contrat?.tauxTva ?? 0.2);
  const prix =
    rdv.prixHt != null
      ? { ht: Number(rdv.prixHt), tva: Number(rdv.montantTva ?? 0), ttc: Number(rdv.prixTotal), taux }
      : ventilerHt(Number(rdv.prixTotal) / (1 + taux), taux);

  const reglement = rdv.numeroFacture ? reglementFacture(rdv) : null;
  const deplacable = contrat ? modificationLibre(contrat, rdv.dateHeure) : false;
  const penalite = contrat ? penaliteAnnulation(contrat, rdv.dateHeure) : 0;
  const modifiable =
    !ctx.lectureSeule &&
    aLaPermissionPro(ctx.role === "DIRECTION" ? "PRO_RESPONSABLE" : ctx.role, "reserver") &&
    rdv.statut !== "TERMINE" &&
    rdv.statut !== "ANNULE";

  return (
    <div className="flex flex-col gap-6">
      <Titre
        titre={libelleDateHeure(rdv.dateHeure)}
        sousTitre={`${rdv.pack.nom} · ${dureeLisible(rdv.dureeMinutes)}`}
        actions={<EtatRdv statut={rdv.statut} />}
      />
      <Link href="/espace-pro/rendez-vous" className="text-sm text-[var(--accent-clair)]">
        ← Tous mes rendez-vous
      </Link>

      <div className="grid gap-4 md:grid-cols-2">
        <Carte className="flex flex-col gap-3">
          <h2 className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--muted)]">Véhicule</h2>
          <p className="text-lg font-medium tabular-nums">{rdv.vehicule.immatriculation ?? "Sans plaque"}</p>
          <p className="text-sm text-[var(--muted)]">
            {[rdv.vehicule.modele, rdv.vehicule.marque].filter(Boolean).join(" · ") || "Modèle non précisé"}
          </p>
          <dl className="mt-2 grid gap-2 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-[var(--muted)]">Lieu</dt>
              <dd className="text-right">
                {rdv.adresse.libelle ? `${rdv.adresse.libelle} — ` : ""}
                {rdv.adresse.adresse}, {rdv.adresse.ville}
              </dd>
            </div>
            {rdv.pretPour && (
              <div className="flex justify-between gap-3">
                <dt className="text-[var(--muted)]">Prêt pour</dt>
                <dd className="text-right">{rdv.pretPour}</dd>
              </div>
            )}
            {rdv.contactSurPlace && (
              <div className="flex justify-between gap-3">
                <dt className="text-[var(--muted)]">Contact sur place</dt>
                <dd className="text-right">{rdv.contactSurPlace}</dd>
              </div>
            )}
            {rdv.emplacementCles && (
              <div className="flex justify-between gap-3">
                <dt className="text-[var(--muted)]">Clés</dt>
                <dd className="text-right">{rdv.emplacementCles}</dd>
              </div>
            )}
            {rdv.reservePar && (
              <div className="flex justify-between gap-3">
                <dt className="text-[var(--muted)]">Réservé par</dt>
                <dd className="text-right">{rdv.reservePar.nom ?? rdv.reservePar.email}</dd>
              </div>
            )}
          </dl>
          {rdv.commentairePro && (
            <p className="rounded-xl border border-[var(--border)] p-3 text-sm text-[var(--muted)]">
              « {rdv.commentairePro} »
            </p>
          )}
        </Carte>

        <Carte className="flex flex-col gap-3">
          <h2 className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--muted)]">Prix</h2>
          <Prix ventilation={prix} taille="grand" />
          <p className="text-xs text-[var(--muted)]">
            TVA {Math.round(taux * 100)} % — {euros(prix.tva)}. Prix figé à la réservation.
          </p>
          {rdv.numeroFacture && reglement && (
            <div className="mt-2 flex flex-col gap-2 border-t border-[var(--border)] pt-3">
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm font-medium">Facture {rdv.numeroFacture}</span>
                <EtatPaiement statut={reglement.statut} />
              </div>
              {rdv.dateEcheance && (
                <p className="text-xs text-[var(--muted)]">
                  À régler avant le {formatParis(rdv.dateEcheance, { dateStyle: "long" })} — reste{" "}
                  {euros(reglement.reste)}.
                </p>
              )}
              <a href={`/api/pro/factures/${rdv.id}/pdf`} className="bo-bouton w-fit" target="_blank" rel="noreferrer">
                Télécharger la facture
              </a>
            </div>
          )}
        </Carte>
      </div>

      {(rdv.photosAvant.length > 0 || rdv.photosApres.length > 0) && (
        <Rubrique titre="Photos de la prestation">
          <div className="grid gap-4 md:grid-cols-2">
            {(["avant", "apres"] as const).map((etape) => {
              const photos = etape === "avant" ? rdv.photosAvant : rdv.photosApres;
              if (photos.length === 0) return null;
              return (
                <Carte key={etape} className="flex flex-col gap-2">
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--muted)]">
                    {etape === "avant" ? "Avant" : "Après"}
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {photos
                      .filter((p) => p.chemin)
                      .map((photo) => (
                        <a
                          key={photo.cle}
                          href={`/api/photos/${rdv.id}/${etape}/${photo.cle}`}
                          target="_blank"
                          rel="noreferrer"
                          className="overflow-hidden rounded-xl border border-[var(--border)]"
                        >
                          <Image
                            src={`/api/photos/${rdv.id}/${etape}/${photo.cle}`}
                            alt={photo.libelle ?? `Photo ${etape}`}
                            width={320}
                            height={240}
                            className="h-28 w-full object-cover"
                            unoptimized
                          />
                        </a>
                      ))}
                  </div>
                </Carte>
              );
            })}
          </div>
        </Rubrique>
      )}

      {modifiable && (
        <Rubrique titre="Modifier ce rendez-vous">
          <ActionsRdvPro
            id={rdv.id}
            deplacable={deplacable}
            penalitePourcent={penalite}
            delaiHeures={contrat?.annulationGratuiteHeures ?? 0}
          />
        </Rubrique>
      )}
    </div>
  );
}
