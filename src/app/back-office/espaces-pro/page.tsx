import Link from "next/link";
import { contratsAEcheance, listerEntreprises, totauxB2B } from "@/lib/entreprises";
import { euros, joursAvantFin, LIBELLE_STATUT_CONTRAT, LIBELLE_STATUT_ENTREPRISE } from "@/lib/pro";
import { debutMoisParis, formatParis, moisParis } from "@/lib/heure";
import { EnTete, Panneau, Section, Stat } from "@/components/backoffice/ui";
import { Pastille } from "@/components/pro/ui";
import NouvelEspacePro from "./NouvelEspacePro";

/**
 * Le tableau de bord B2B.
 *
 * Trois questions, dans cet ordre : qui attend quelque chose de nous, qui
 * nous doit de l'argent, et quels contrats arrivent à terme. Le reste est
 * du détail qui se lit sur la fiche d'un client.
 */
export default async function EspacesPro() {
  const maintenant = new Date();
  const [entreprises, totaux, echeances] = await Promise.all([
    listerEntreprises(),
    totauxB2B(debutMoisParis(maintenant)),
    contratsAEcheance(60),
  ]);

  const enAttente = entreprises.filter((e) => e.statut === "EN_ATTENTE");
  const enTest = entreprises.filter((e) => e.contrats[0]?.statut === "EN_TEST");
  const avecExclusivite = entreprises.filter((e) => e.contrats[0]?.exclusivite).length;

  return (
    <div className="flex flex-col gap-8">
      <EnTete
        titre="Espaces Pro"
        sousTitre={`${totaux.actifs} société${totaux.actifs > 1 ? "s" : ""} active${totaux.actifs > 1 ? "s" : ""} — ${moisParis(maintenant)}`}
      />

      <Section titre="Ce mois-ci">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <Stat titre="CA pro HT" valeur={euros(totaux.ht)} ton="accent" detail={`${euros(totaux.ttc)} TTC`} />
          <Stat titre="Véhicules" valeur={String(totaux.vehicules)} />
          <Stat titre="Encore dû" valeur={euros(totaux.resteDu)} />
          <Stat
            titre="En retard"
            valeur={euros(totaux.enRetard)}
            ton={totaux.enRetard > 0 ? "negatif" : "positif"}
          />
          <Stat
            titre="Demandes"
            valeur={String(totaux.enAttente)}
            ton={totaux.enAttente > 0 ? "accent" : "normal"}
            detail={totaux.enAttente > 0 ? "À traiter" : "Rien en attente"}
          />
        </div>
      </Section>

      <Section titre="Contrats">
        <div className="grid gap-3 md:grid-cols-3">
          <Panneau>
            <p className="text-xs uppercase tracking-[0.16em] text-[var(--muted)]">En période de test</p>
            {enTest.length === 0 ? (
              <p className="mt-2 text-sm text-[var(--muted)]">Aucune.</p>
            ) : (
              <ul className="mt-2 flex flex-col gap-1 text-sm">
                {enTest.map((e) => {
                  const depuis = Math.floor(
                    (maintenant.getTime() - new Date(e.contrats[0].dateDebut).getTime()) / 86400000
                  );
                  return (
                    <li key={e.id}>
                      <Link href={`/back-office/espaces-pro/${e.id}`} className="hover:text-[var(--accent-clair)]">
                        {e.raisonSociale} — depuis {depuis} jour{depuis > 1 ? "s" : ""}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </Panneau>

          <Panneau>
            <p className="text-xs uppercase tracking-[0.16em] text-[var(--muted)]">Avec exclusivité</p>
            <p className="mt-2 text-2xl font-semibold tabular-nums">{avecExclusivite}</p>
            <p className="mt-1 text-xs text-[var(--muted)]">
              Contrats portant une clause d&apos;exclusivité en cours.
            </p>
          </Panneau>

          <Panneau>
            <p className="text-xs uppercase tracking-[0.16em] text-[var(--muted)]">À échéance sous 60 jours</p>
            {echeances.length === 0 ? (
              <p className="mt-2 text-sm text-[var(--muted)]">Aucun.</p>
            ) : (
              <ul className="mt-2 flex flex-col gap-1 text-sm">
                {echeances.map((c) => {
                  const jours = joursAvantFin(c.dateFin, maintenant);
                  return (
                    <li key={c.id}>
                      <Link
                        href={`/back-office/espaces-pro/${c.entreprise.id}`}
                        className="hover:text-[var(--accent-clair)]"
                      >
                        {c.entreprise.raisonSociale} — fin dans {jours} jour{(jours ?? 0) > 1 ? "s" : ""}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </Panneau>
        </div>
      </Section>

      {enAttente.length > 0 && (
        <Section titre="Demandes en attente" aide="Reçues depuis la page publique">
          <div className="flex flex-col gap-2">
            {enAttente.map((e) => (
              <Link
                key={e.id}
                href={`/back-office/espaces-pro/${e.id}`}
                className="bo-creneau flex flex-wrap items-center justify-between gap-3 rounded-xl p-3"
                style={{ ["--teinte" as string]: "var(--warning)" }}
              >
                <span>
                  <span className="block font-medium">{e.raisonSociale}</span>
                  <span className="text-xs text-[var(--muted)]">
                    SIRET {e.siret}
                    {e.emailFacturation ? ` · ${e.emailFacturation}` : ""}
                  </span>
                </span>
                <span className="text-xs text-[var(--muted)]">
                  {formatParis(e.createdAt, { dateStyle: "long" })}
                </span>
              </Link>
            ))}
          </div>
        </Section>
      )}

      <Section titre="Toutes les sociétés" aide={`${entreprises.length} au total`}>
        <Panneau className="overflow-x-auto">
          <table className="w-full min-w-[46rem] text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wide text-[var(--muted)]">
                <th className="pb-2 pr-3 font-medium">Société</th>
                <th className="pb-2 pr-3 font-medium">Espace</th>
                <th className="pb-2 pr-3 font-medium">Contrat</th>
                <th className="pb-2 pr-3 text-right font-medium">Rendez-vous</th>
                <th className="pb-2 pr-3 text-right font-medium">Comptes</th>
                <th className="pb-2 font-medium">Créé le</th>
              </tr>
            </thead>
            <tbody>
              {entreprises.map((e) => (
                <tr key={e.id} className="border-t border-[var(--border)]">
                  <td className="py-2 pr-3">
                    <Link href={`/back-office/espaces-pro/${e.id}`} className="hover:text-[var(--accent-clair)]">
                      {e.raisonSociale}
                      {e.demo && <span className="ml-2 text-xs text-[var(--muted)]">démo</span>}
                    </Link>
                  </td>
                  <td className="py-2 pr-3">
                    <Pastille
                      libelle={LIBELLE_STATUT_ENTREPRISE[e.statut]}
                      ton={e.statut === "ACTIVE" ? "positif" : e.statut === "EN_ATTENTE" ? "attente" : "alerte"}
                    />
                  </td>
                  <td className="py-2 pr-3 text-[var(--muted)]">
                    {e.contrats[0] ? LIBELLE_STATUT_CONTRAT[e.contrats[0].statut] : "Aucun"}
                  </td>
                  <td className="py-2 pr-3 text-right tabular-nums">{e._count.rendezVous}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{e._count.utilisateurs}</td>
                  <td className="py-2 text-xs text-[var(--muted)]">{formatParis(e.createdAt, { dateStyle: "short" })}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panneau>
      </Section>

      <Section titre="Ouvrir un espace" aide="Depuis un SIRET, en deux minutes">
        <NouvelEspacePro />
      </Section>
    </div>
  );
}
