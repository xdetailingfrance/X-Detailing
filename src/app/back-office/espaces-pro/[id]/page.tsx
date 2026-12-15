import Link from "next/link";
import { notFound } from "next/navigation";
import { entrepriseComplete, porteeDuRetrait } from "@/lib/entreprises";
import { releveDuMois } from "@/lib/relevePro";
import { db } from "@/lib/db";
import {
  euros,
  joursAvantFin,
  LIBELLE_STATUT_CONTRAT,
  LIBELLE_STATUT_ENTREPRISE,
  statutPaiement,
  ventilerLignes,
} from "@/lib/pro";
import { LIBELLE_ROLE } from "@/lib/permissions";
import { formatParis, libelleDateHeure, moisParis } from "@/lib/heure";
import { EnTete, Panneau, Section, Stat } from "@/components/backoffice/ui";
import { EtatPaiement, Pastille } from "@/components/pro/ui";
import GestionSites from "@/components/pro/GestionSites";
import Contresignature from "./Contresignature";
import StatutEspace from "./StatutEspace";
import FormulaireContrat from "./FormulaireContrat";
import Reglement from "./Reglement";

/**
 * La fiche d'une société.
 *
 * Tout ce qui la concerne tient ici : son contrat et ses versions, sa
 * grille, ses comptes, ses rendez-vous, ses factures et ses encours. Les
 * totaux du mois sont CALCULÉS, jamais saisis.
 */
export default async function FicheEspacePro({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const entreprise = await entrepriseComplete(id);
  if (!entreprise) notFound();

  const maintenant = new Date();
  const mois = moisParis(maintenant);
  const contrat = entreprise.contrats[0] ?? null;
  const releve = await releveDuMois(id, mois, contrat?.tauxTva ?? 0.2);
  // Les sites retirés ne s'affichent pas : ils ne servent plus à réserver.
  const sites = entreprise.client.adresses.filter((a) => a.actif);
  // Ce qu'un retrait emporterait, et surtout ce qu'il conserve : le dire
  // avant, pas après.
  const porte = await porteeDuRetrait(id);

  // Tous les rendez-vous de la société, et le détail du règlement de chacun.
  const rendezVous = await db.rendezVous.findMany({
    where: { entrepriseId: id },
    include: {
      vehicule: { select: { immatriculation: true, modele: true } },
      pack: { select: { nom: true } },
      paiements: { select: { montant: true } },
    },
    orderBy: { dateHeure: "desc" },
    take: 100,
  });

  const factures = rendezVous
    .filter((r) => r.numeroFacture)
    .map((r) => {
      const total = r.prixTotal.toNumber();
      const encaisse = r.paiements.reduce((s, p) => s + p.montant.toNumber(), 0);
      return {
        id: r.id,
        numero: r.numeroFacture!,
        date: r.dateHeure,
        echeance: r.dateEcheance,
        vehicule: r.vehicule.immatriculation ?? "—",
        prestation: r.pack.nom,
        ht: r.prixHt?.toNumber() ?? 0,
        total,
        encaisse,
        reste: Math.round((total - encaisse) * 100) / 100,
        statut: statutPaiement(total, encaisse, r.dateEcheance, maintenant),
      };
    });

  const resteDu = Math.round(factures.reduce((s, f) => s + Math.max(0, f.reste), 0) * 100) / 100;
  const enRetard = Math.round(
    factures.filter((f) => f.statut === "EN_RETARD").reduce((s, f) => s + f.reste, 0) * 100
  ) / 100;
  const jours = contrat ? joursAvantFin(contrat.dateFin, maintenant) : null;

  // Historique mois par mois, sur les douze derniers.
  const parMois = new Map<string, { vehicules: number; ht: number }>();
  for (const r of rendezVous) {
    if (r.statut === "ANNULE") continue;
    const cle = moisParis(r.dateHeure);
    const courant = parMois.get(cle) ?? { vehicules: 0, ht: 0 };
    parMois.set(cle, { vehicules: courant.vehicules + 1, ht: courant.ht + (r.prixHt?.toNumber() ?? 0) });
  }
  const historique = [...parMois.entries()].sort((a, b) => b[0].localeCompare(a[0])).slice(0, 12);

  const packs = await db.pack.findMany({ where: { actif: true }, select: { id: true, nom: true } });

  return (
    <div className="flex flex-col gap-8">
      <EnTete
        titre={entreprise.raisonSociale}
        sousTitre={
          <>
            SIRET {entreprise.siret}
            {entreprise.tvaIntra ? ` · TVA ${entreprise.tvaIntra}` : ""}
            {entreprise.demo ? " · espace de démonstration" : ""}
          </>
        }
        actions={
          <div className="flex flex-wrap gap-2">
            <a href={`/api/entreprises/${entreprise.id}/apercu`} className="bo-bouton">
              Voir son espace
            </a>
            <Link href="/back-office/espaces-pro" className="bo-bouton">
              Toutes les sociétés
            </Link>
          </div>
        }
      />

      <Section titre="Ce mois-ci" aide="Calculé automatiquement depuis les prestations">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <Stat titre="Véhicules" valeur={String(releve?.lignes.length ?? 0)} />
          <Stat
            titre="Total HT"
            valeur={euros(releve?.totalHt ?? 0)}
            ton="accent"
            detail={`${euros(releve?.totalTtc ?? 0)} TTC`}
          />
          <Stat titre="Déjà payé" valeur={euros(releve?.paye ?? 0)} ton="positif" />
          <Stat titre="Reste dû (total)" valeur={euros(resteDu)} />
          <Stat titre="En retard" valeur={euros(enRetard)} ton={enRetard > 0 ? "negatif" : "positif"} />
        </div>
        {contrat?.volumeMensuel && releve && (
          <p className="text-xs text-[var(--muted)]">
            Engagement de volume : {releve.lignes.length} / {contrat.volumeMensuel} véhicules ce mois-ci.
          </p>
        )}
      </Section>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panneau className="flex flex-col gap-3">
          <h2 className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--muted)]">Société</h2>
          <dl className="grid gap-2 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-[var(--muted)]">Espace</dt>
              <dd>
                <Pastille
                  libelle={LIBELLE_STATUT_ENTREPRISE[entreprise.statut]}
                  ton={entreprise.statut === "ACTIVE" ? "positif" : entreprise.statut === "EN_ATTENTE" ? "attente" : "alerte"}
                />
              </dd>
            </div>
            {entreprise.adresseSiege && (
              <div className="flex justify-between gap-3">
                <dt className="text-[var(--muted)]">Siège</dt>
                <dd className="text-right">
                  {entreprise.adresseSiege}
                  <span className="block text-xs text-[var(--muted)]">
                    {entreprise.codePostalSiege} {entreprise.villeSiege}
                  </span>
                </dd>
              </div>
            )}
            <div className="flex justify-between gap-3">
              <dt className="text-[var(--muted)]">Facturation</dt>
              <dd>{entreprise.emailFacturation ?? <span className="text-[var(--warning)]">non renseignée</span>}</dd>
            </div>
            {entreprise.telephone && (
              <div className="flex justify-between gap-3">
                <dt className="text-[var(--muted)]">Téléphone</dt>
                <dd>{entreprise.telephone}</dd>
              </div>
            )}
            <div className="flex justify-between gap-3">
              <dt className="text-[var(--muted)]">Sites</dt>
              <dd className="text-right">
                {sites.length === 0 ? (
                  <span className="text-[var(--warning)]">aucun</span>
                ) : (
                  `${sites.length} site${sites.length > 1 ? "s" : ""}`
                )}
              </dd>
            </div>
          </dl>
          {entreprise.demande && (
            <p className="rounded-xl border border-[var(--border)] p-3 text-sm text-[var(--muted)]">
              « {entreprise.demande} »
            </p>
          )}
          <StatutEspace
            id={entreprise.id}
            statut={entreprise.statut}
            raisonSociale={entreprise.raisonSociale}
            porte={porte}
          />
        </Panneau>

        <Panneau className="flex flex-col gap-3">
          <h2 className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--muted)]">Comptes</h2>
          {entreprise.utilisateurs.length === 0 ? (
            <p className="text-sm text-[var(--muted)]">
              Aucun compte. Invitez le responsable depuis l&apos;espace, ou envoyez-lui une invitation.
            </p>
          ) : (
            <ul className="flex flex-col gap-2 text-sm">
              {entreprise.utilisateurs.map((u) => (
                <li key={u.id} className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    <span className="block">{u.nom ?? u.email}</span>
                    {u.nom && <span className="text-xs text-[var(--muted)]">{u.email}</span>}
                  </span>
                  <span className="flex items-center gap-2">
                    <Pastille libelle={LIBELLE_ROLE[u.role]} ton={u.actif ? "accent" : "neutre"} />
                    {!u.actif && <span className="text-xs text-[var(--muted)]">accès retiré</span>}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panneau>
      </div>

      <Section titre="Sites d'intervention" aide="Chaque établissement se réserve indépendamment">
        <Panneau>
          <GestionSites sites={sites} base={`/api/entreprises/${entreprise.id}/sites`} />
        </Panneau>
      </Section>

      <Section
        titre="Contrat"
        aide={
          contrat
            ? `Version ${contrat.version}${jours != null ? ` — fin dans ${jours} jours` : ""}`
            : "Aucun contrat : la société ne peut pas réserver"
        }
      >
        {contrat && (
          <Panneau className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Pastille
                libelle={LIBELLE_STATUT_CONTRAT[contrat.statut]}
                ton={contrat.statut === "ACTIF" ? "positif" : contrat.statut === "EN_TEST" ? "attente" : "neutre"}
              />
              <span className="text-xs text-[var(--muted)]">
                Depuis le {formatParis(contrat.dateDebut, { dateStyle: "long" })}
                {contrat.dateFin ? ` — jusqu'au ${formatParis(contrat.dateFin, { dateStyle: "long" })}` : ""}
              </span>
            </div>
            <dl className="grid gap-2 text-sm sm:grid-cols-2">
              <div className="flex justify-between gap-3">
                <dt className="text-[var(--muted)]">Validation</dt>
                <dd>{contrat.modeValidation === "AUTOMATIQUE" ? "Automatique" : "Manuelle"}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-[var(--muted)]">Délai minimum</dt>
                <dd>{contrat.delaiMinHeures} h</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-[var(--muted)]">Échéance</dt>
                <dd>{contrat.echeanceJours} jours</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-[var(--muted)]">Temps de route</dt>
                <dd>{contrat.tamponTrajetMinutes} min</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-[var(--muted)]">Exclusivité</dt>
                <dd>{contrat.exclusivite ? (contrat.perimetreExclusivite ?? "oui") : "non"}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-[var(--muted)]">Signature</dt>
                <dd>
                  {contrat.signeLe
                    ? `${formatParis(contrat.signeLe, { dateStyle: "short" })} — ${contrat.signataire ?? ""}`
                    : "non signé"}
                </dd>
              </div>
            </dl>
            {contrat.tarifs.length > 0 && (
              <div className="flex flex-col gap-1 border-t border-[var(--border)] pt-3 text-sm">
                {contrat.tarifs.map((t) => (
                  <div key={t.id} className="flex justify-between gap-3">
                    <span>
                      {t.pack.nom}
                      {t.categorie ? ` · ${t.categorie.toLowerCase()}` : ""}
                      <span className="ml-2 text-xs text-[var(--muted)]">{t.dureeMinutes} min</span>
                    </span>
                    <span className="tabular-nums">{euros(t.prixHt)} HT</span>
                  </div>
                ))}
              </div>
            )}
            <div className="flex flex-wrap items-center gap-3 border-t border-[var(--border)] pt-3">
              <a href={`/api/contrats/${contrat.id}/pdf`} target="_blank" rel="noreferrer" className="bo-bouton">
                Contrat en PDF
              </a>
              <span className="text-xs text-[var(--muted)]">
                {contrat.signeLe && contrat.contresigneLe
                  ? "Signé des deux parties."
                  : contrat.signeLe
                    ? "Signé par le client — votre contresignature manque."
                    : contrat.contresigneLe
                      ? "Contresigné — la signature du client manque."
                      : "Aucune signature pour l'instant."}
              </span>
            </div>
            {!contrat.contresigneLe && (
              <Contresignature
                contratId={contrat.id}
                version={contrat.version}
                signeParLeClient={contrat.signeLe != null}
              />
            )}
            {entreprise.contrats.length > 1 && (
              <p className="text-xs text-[var(--muted)]">
                {entreprise.contrats.length} versions au total — les rendez-vous déjà pris restent au prix de la leur.
              </p>
            )}
          </Panneau>
        )}
        <FormulaireContrat entrepriseId={entreprise.id} contratActuel={contrat} packs={packs} />
      </Section>

      <Section titre="Factures" aide={`${factures.length} émise${factures.length > 1 ? "s" : ""}`}>
        {factures.length === 0 ? (
          <Panneau>
            <p className="text-sm text-[var(--muted)]">Aucune facture pour l&apos;instant.</p>
          </Panneau>
        ) : (
          <div className="flex flex-col gap-2">
            {factures.map((facture) => (
              <Panneau key={facture.id} className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span>
                    <span className="block font-medium tabular-nums">{facture.numero}</span>
                    <span className="text-xs text-[var(--muted)]">
                      {formatParis(facture.date, { dateStyle: "long" })} — {facture.vehicule} · {facture.prestation}
                      {facture.echeance ? ` · échéance ${formatParis(facture.echeance, { dateStyle: "short" })}` : ""}
                    </span>
                  </span>
                  <span className="flex items-center gap-4">
                    <span className="text-right text-sm tabular-nums">
                      <span className="block font-medium">{euros(facture.ht)} HT</span>
                      <span className="block text-xs text-[var(--muted)]">
                        {euros(facture.total)} TTC — reste {euros(Math.max(0, facture.reste))}
                      </span>
                    </span>
                    <EtatPaiement statut={facture.statut} />
                  </span>
                </div>
                <Reglement
                  id={facture.id}
                  numero={facture.numero}
                  reste={facture.reste}
                  relancable={facture.reste > 0}
                />
              </Panneau>
            ))}
          </div>
        )}
      </Section>

      <Section titre="Historique mensuel">
        <Panneau className="overflow-x-auto">
          <table className="w-full min-w-[22rem] text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wide text-[var(--muted)]">
                <th className="pb-2 pr-3 font-medium">Mois</th>
                <th className="pb-2 pr-3 text-right font-medium">Véhicules</th>
                <th className="pb-2 pr-3 text-right font-medium">Total HT</th>
                <th className="pb-2 text-right font-medium">Total TTC</th>
              </tr>
            </thead>
            <tbody>
              {historique.map(([cle, valeurs]) => {
                const total = ventilerLignes([valeurs.ht], contrat?.tauxTva ?? 0.2);
                return (
                  <tr key={cle} className="border-t border-[var(--border)]">
                    <td className="py-2 pr-3 tabular-nums">{cle}</td>
                    <td className="py-2 pr-3 text-right tabular-nums">{valeurs.vehicules}</td>
                    <td className="py-2 pr-3 text-right tabular-nums">{euros(total.ht)}</td>
                    <td className="py-2 text-right tabular-nums">{euros(total.ttc)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Panneau>
      </Section>

      <Section titre="Rendez-vous" aide="Les cent derniers">
        <Panneau className="flex flex-col gap-1 text-sm">
          {rendezVous.length === 0 ? (
            <p className="text-[var(--muted)]">Aucun rendez-vous.</p>
          ) : (
            rendezVous.map((r) => (
              <Link
                key={r.id}
                href={`/back-office/rendez-vous/${r.id}`}
                className="flex flex-wrap justify-between gap-2 py-1 text-[var(--muted)] hover:text-[var(--foreground)]"
              >
                <span>
                  {libelleDateHeure(r.dateHeure)} — {r.vehicule.immatriculation ?? "véhicule"} · {r.pack.nom}
                </span>
                <span className="tabular-nums">
                  {r.prixHt ? `${euros(r.prixHt.toNumber())} HT` : "—"}
                  {r.numeroFacture ? ` · ${r.numeroFacture}` : ""}
                </span>
              </Link>
            ))
          )}
        </Panneau>
      </Section>
    </div>
  );
}
