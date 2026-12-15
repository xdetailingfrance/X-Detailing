import { redirect } from "next/navigation";
import { contextePro, contratApplicable, dernierContrat } from "@/lib/espacePro";
import { aLaPermissionPro } from "@/lib/permissions";
import { euros, joursAvantFin, LIBELLE_STATUT_CONTRAT, prixApresRemiseDuree, ventilerHt } from "@/lib/pro";
import { dureeLisible, formatParis } from "@/lib/heure";
import { Carte, Pastille, Prix, Rubrique, Titre, Vide } from "@/components/pro/ui";
import SignatureContrat from "./SignatureContrat";

/**
 * Le contrat, en lecture seule.
 *
 * Le client lit ses prix, ses durées, ses règles. Il ne les modifie jamais :
 * ce qui le facture ne se règle pas depuis son propre espace.
 */
export default async function ContratPro() {
  const ctx = await contextePro();
  if (!ctx) return null;
  if (ctx.role !== "DIRECTION" && !aLaPermissionPro(ctx.role, "contrat")) redirect("/espace-pro");

  const contrat = (await contratApplicable(ctx.entrepriseId)) ?? (await dernierContrat(ctx.entrepriseId));
  if (!contrat) {
    return (
      <div className="flex flex-col gap-6">
        <Titre titre="Mon contrat" />
        <Vide>Aucun contrat n&apos;est encore posé. Nous le préparons et vous le soumettons.</Vide>
      </div>
    );
  }

  const jours = joursAvantFin(contrat.dateFin);
  const packs = [...new Set(contrat.tarifs.filter((t) => t.actif).map((t) => t.packId))];
  const peutSigner =
    !ctx.lectureSeule && ctx.role === "PRO_RESPONSABLE" && !contrat.signeLe && contrat.statut !== "TERMINE";

  return (
    <div className="flex flex-col gap-6">
      <Titre
        titre="Mon contrat"
        sousTitre={`Version ${contrat.version} — en vigueur depuis le ${formatParis(contrat.dateDebut, { dateStyle: "long" })}`}
        actions={<Pastille libelle={LIBELLE_STATUT_CONTRAT[contrat.statut]} ton={contrat.statut === "ACTIF" ? "positif" : "accent"} />}
      />

      <div className="grid gap-4 md:grid-cols-2">
        <Carte className="flex flex-col gap-3">
          <h2 className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--muted)]">Engagement</h2>
          <dl className="grid gap-2 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-[var(--muted)]">Durée</dt>
              <dd>{contrat.dureeMois ? `${contrat.dureeMois} mois` : "Sans engagement"}</dd>
            </div>
            {contrat.dateFin && (
              <div className="flex justify-between gap-3">
                <dt className="text-[var(--muted)]">Échéance</dt>
                <dd className="text-right">
                  {formatParis(contrat.dateFin, { dateStyle: "long" })}
                  {jours != null && <span className="block text-xs text-[var(--muted)]">dans {jours} jours</span>}
                </dd>
              </div>
            )}
            <div className="flex justify-between gap-3">
              <dt className="text-[var(--muted)]">Reconduction</dt>
              <dd>{contrat.tacitReconduction ? `Tacite, préavis ${contrat.preavisJours} jours` : "Non tacite"}</dd>
            </div>
            {contrat.remiseDureePourcent > 0 && (
              <div className="flex justify-between gap-3">
                <dt className="text-[var(--muted)]">Remise de durée</dt>
                <dd>−{contrat.remiseDureePourcent} % sur la grille</dd>
              </div>
            )}
            {contrat.signeLe && (
              <div className="flex justify-between gap-3">
                <dt className="text-[var(--muted)]">Votre signature</dt>
                <dd className="text-right">
                  {formatParis(contrat.signeLe, { dateStyle: "long" })}
                  {contrat.signataire && <span className="block text-xs text-[var(--muted)]">{contrat.signataire}</span>}
                </dd>
              </div>
            )}
            {contrat.contresigneLe && (
              <div className="flex justify-between gap-3">
                <dt className="text-[var(--muted)]">Signature X Detailing</dt>
                <dd className="text-right">
                  {formatParis(contrat.contresigneLe, { dateStyle: "long" })}
                  {contrat.contresignataire && (
                    <span className="block text-xs text-[var(--muted)]">{contrat.contresignataire}</span>
                  )}
                </dd>
              </div>
            )}
          </dl>
        </Carte>

        <Carte className="flex flex-col gap-3">
          <h2 className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--muted)]">Règles</h2>
          <dl className="grid gap-2 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-[var(--muted)]">Validation</dt>
              <dd>{contrat.modeValidation === "AUTOMATIQUE" ? "Automatique" : "Par nos soins"}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-[var(--muted)]">Délai de réservation</dt>
              <dd>{contrat.delaiMinHeures} h à l&apos;avance</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-[var(--muted)]">Annulation</dt>
              <dd className="text-right">
                Gratuite jusqu&apos;à {contrat.annulationGratuiteHeures} h avant
                {contrat.annulationPourcent > 0 && (
                  <span className="block text-xs text-[var(--muted)]">puis {contrat.annulationPourcent} % facturés</span>
                )}
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-[var(--muted)]">Règlement</dt>
              <dd>Virement à {contrat.echeanceJours} jours</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-[var(--muted)]">TVA</dt>
              <dd>{Math.round(contrat.tauxTva * 100)} %</dd>
            </div>
            {contrat.volumeMensuel && (
              <div className="flex justify-between gap-3">
                <dt className="text-[var(--muted)]">Volume mensuel</dt>
                <dd>{contrat.volumeMensuel} véhicules</dd>
              </div>
            )}
          </dl>
        </Carte>
      </div>

      {contrat.exclusivite && (
        <Carte className="border-[var(--accent)]/40">
          <h2 className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--accent-clair)]">Exclusivité</h2>
          <p className="mt-2 text-sm">
            {contrat.perimetreExclusivite
              ? `Périmètre : ${contrat.perimetreExclusivite}.`
              : "Le périmètre de l'exclusivité est précisé au contrat."}
          </p>
          {contrat.clauseExclusivite && (
            <p className="mt-2 whitespace-pre-line text-sm text-[var(--muted)]">{contrat.clauseExclusivite}</p>
          )}
        </Carte>
      )}

      <Rubrique titre="Grille de prix" aide="Prix négociés, figés à chaque réservation">
        {packs.length === 0 ? (
          <Vide>Aucune prestation n&apos;est encore inscrite à votre contrat.</Vide>
        ) : (
          <div className="flex flex-col gap-2">
            {packs.map((packId) => {
              const lignes = contrat.tarifs.filter((t) => t.packId === packId && t.actif);
              return (
                <Carte key={packId} className="flex flex-col gap-2">
                  <p className="font-medium">{lignes[0].pack.nom}</p>
                  {lignes.map((ligne) => (
                    <div key={ligne.id} className="flex flex-wrap items-center justify-between gap-3 text-sm">
                      <span className="text-[var(--muted)]">
                        {ligne.categorie ? `Gabarit ${ligne.categorie.toLowerCase()}` : "Tous gabarits"} ·{" "}
                        {dureeLisible(ligne.dureeMinutes)}
                      </span>
                      <Prix
                        ventilation={ventilerHt(
                          prixApresRemiseDuree(ligne.prixHt, contrat.remiseDureePourcent),
                          contrat.tauxTva
                        )}
                      />
                    </div>
                  ))}
                </Carte>
              );
            })}
          </div>
        )}
      </Rubrique>

      {contrat.supplements.filter((s) => s.actif).length > 0 && (
        <Rubrique titre="Suppléments" aide="Ajoutés par nos soins en fin de prestation, photo à l'appui">
          <Carte className="flex flex-col gap-2 text-sm">
            {contrat.supplements
              .filter((s) => s.actif)
              .map((s) => (
                <div key={s.id} className="flex justify-between gap-3">
                  <span>{s.libelle}</span>
                  <span className="tabular-nums">{euros(s.prixHt)} HT</span>
                </div>
              ))}
          </Carte>
        </Rubrique>
      )}

      <Rubrique titre="Le document" aide="À relire, à archiver, à faire signer">
        <Carte className="flex flex-col gap-3">
          <p className="text-sm text-[var(--muted)]">
            {contrat.signeLe && contrat.contresigneLe
              ? "Votre contrat est signé des deux parties. L'exemplaire ci-dessous porte les deux signatures."
              : contrat.signeLe
                ? "Vous avez signé. Le document portera les deux signatures dès que X Detailing aura contresigné."
                : contrat.contresigneLe
                  ? "X Detailing a signé. Le contrat sera complet dès votre signature, ci-dessous."
                  : "Votre contrat reprend la grille, les durées, les règles d'annulation et de règlement telles qu'elles s'appliquent aujourd'hui."}
          </p>
          <a
            href="/api/pro/contrat/pdf"
            target="_blank"
            rel="noreferrer"
            className="w-fit rounded-full border border-[var(--border)] px-4 py-2 text-sm transition-colors hover:border-[var(--accent)]/60 hover:text-[var(--accent-clair)]"
          >
            Télécharger le contrat en PDF
          </a>
        </Carte>
      </Rubrique>

      {peutSigner && (
        <Rubrique titre="Signature" aide="Signer n'est pas obligatoire pour réserver">
          <SignatureContrat version={contrat.version} />
        </Rubrique>
      )}
    </div>
  );
}
