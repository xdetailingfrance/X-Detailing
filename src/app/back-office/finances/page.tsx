import { redirect } from "next/navigation";
import { db, sansDecimal } from "@/lib/db";
import { getSession } from "@/lib/session";
import { aLaPermission } from "@/lib/permissions";
import { debutJourParis, debutMoisParis, debutSemaineParis, moisParis } from "@/lib/heure";
import { partsEntre } from "@/lib/partsReseau";
import { FACTURE_PAR_XD } from "@/lib/reseau";
import DepensesForm from "./DepensesForm";
import { commissionDe, lireReglages, tauxApplicable } from "@/lib/commission";

export const dynamic = "force-dynamic";


// Page strictement réservée au rôle OWNER — règle absolue n°16 du cahier
// des charges (CA, commissions, marge jamais visibles du Commercial ou de
// l'Opérateur). Défense en profondeur : déjà filtré par le middleware.
export default async function FinancesPage() {
  const session = await getSession();
  if (!session || !aLaPermission(session.role, "finances")) redirect("/back-office");

    const maintenant = new Date();
    const debutsPeriodes = {
      jour: debutJourParis(maintenant),
      semaine: debutSemaineParis(maintenant),
      mois: debutMoisParis(maintenant),
    };

    const rdvMois = sansDecimal(
      await db.rendezVous.findMany({
        // Les lavages des licenciés sont leur chiffre d'affaires, pas le nôtre.
        where: { statut: { not: "ANNULE" }, dateHeure: { gte: debutsPeriodes.mois }, ...FACTURE_PAR_XD },
        include: { operateur: true },
      })
    );

    function sommer(depuis: Date) {
      return rdvMois.filter((r) => r.dateHeure >= depuis).reduce((total, r) => total + r.prixTotal, 0);
    }

  const reseau = await partsEntre(debutsPeriodes.mois, maintenant);
  const caJour = sommer(debutsPeriodes.jour);
  const caSemaine = sommer(debutsPeriodes.semaine);
  const caMois = sommer(debutsPeriodes.mois);
  // Seuls les acomptes validés par Stripe sont comptés comme encaissés.
  const acomptesEncaissesMois = rdvMois.filter((r) => r.acompteStatut === "PAYE").reduce((total, r) => total + r.acompte, 0);
  const resteAEncaisserMois = caMois - acomptesEncaissesMois;
  const reglages = await lireReglages();
  /*
   * La commission se lit sur chaque prestation, au taux figé lors de sa
   * clôture — jamais recalculée au taux du jour, qui changerait les mois
   * déjà clos. Les prestations encore ouvertes sont estimées au taux
   * courant de leur opérateur, et l'affichage le dit.
   */
  const commissionMois = Math.round(
    rdvMois.reduce((total, r) => {
      if (r.commissionMontant != null) return total + commissionDe(r);
      const taux = tauxApplicable(
        r.operateur ? { sousLicence: r.operateur.sousLicence, tauxCommission: r.operateur.tauxCommission } : null,
        reglages
      );
      return total + r.prixTotal * taux;
    }, 0) * 100
  ) / 100;
  const depenses = sansDecimal(await db.depensesMensuelles.findUnique({ where: { mois: moisParis(maintenant) }})) ?? { depenses: 0, publicite: 0 };

  const parOperateur = new Map<
    string,
    { nom: string; ca: number; nb: number; commission: number; sousLicence: boolean; taux: number }
  >();
  for (const r of rdvMois) {
    if (!r.operateurId) continue;
    const operateur = r.operateur;
    if (!operateur) continue;
    const entree =
      parOperateur.get(operateur.id) ??
      {
        nom: `${operateur.prenom} ${operateur.nom}`,
        ca: 0,
        nb: 0,
        commission: 0,
        sousLicence: operateur.sousLicence,
        taux: tauxApplicable(
          { sousLicence: operateur.sousLicence, tauxCommission: operateur.tauxCommission },
          reglages
        ),
      };
    entree.ca += r.prixTotal;
    entree.nb += 1;
    // Figée si la prestation est close, estimée au taux courant sinon.
    entree.commission += r.commissionMontant != null ? commissionDe(r) : r.prixTotal * entree.taux;
    parOperateur.set(operateur.id, entree);
  }

    return (
      <div className="flex flex-col gap-8">
        <div>
          <h1 className="text-xl md:text-2xl font-semibold">Finances</h1>
          <p className="text-[var(--muted)] text-sm mt-1">
            Réservé à la Direction — visible uniquement par le rôle OWNER.
          </p>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <Carte titre="CA réservé du jour" valeur={`${caJour.toFixed(0)} €`} />
          <Carte titre="CA réservé de la semaine" valeur={`${caSemaine.toFixed(0)} €`} />
          <Carte titre="CA réservé du mois" valeur={`${caMois.toFixed(0)} €`} />
          <Carte
            titre={
              reglages.commissionActive
                ? "Commission de licence (mois)"
                : "Commission de licence — désactivée"
            }
            valeur={`${commissionMois.toFixed(0)} €`}
          />
        </div>

        {reseau.lavages > 0 && (
          <div className="grid grid-cols-2 gap-4">
            <Carte titre="Commissions réseau (mois, TTC)" valeur={`${reseau.parts.toFixed(2)} €`} />
            <Carte titre="Lavages des licenciés (leur CA)" valeur={`${reseau.lavages} · ${reseau.caLicencies.toFixed(0)} €`} />
          </div>
        )}

        <div className="grid grid-cols-2 gap-4">
          <Carte titre="Acomptes payés en ligne (mois)" valeur={`${acomptesEncaissesMois.toFixed(2)} €`} />
          <Carte titre="Reste à encaisser (mois, estimation)" valeur={`${resteAEncaisserMois.toFixed(2)} €`} />
        </div>

        <div>
          <h2 className="text-lg font-medium mb-3">CA par opérateur (mois en cours)</h2>
          <div className="rounded-lg border border-[var(--border)] overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <thead className="bg-[var(--surface)] text-[var(--muted)] text-left">
                <tr>
                  <th className="px-4 py-2">Opérateur</th>
                  <th className="px-4 py-2">RDV</th>
                  <th className="px-4 py-2">CA</th>
                  <th className="px-4 py-2">Commission de licence</th>
                </tr>
              </thead>
              <tbody>
                {parOperateur.size === 0 && (
                  <tr>
                    <td colSpan={4} className="px-4 py-6 text-center text-[var(--muted)]">
                      Aucune donnée ce mois-ci.
                    </td>
                  </tr>
                )}
                {[...parOperateur.values()]
                  .sort((a, b) => b.ca - a.ca)
                  .map((o) => (
                    <tr key={o.nom} className="border-t border-[var(--border)]">
                      <td className="px-4 py-2">{o.nom}</td>
                      <td className="px-4 py-2">{o.nb}</td>
                      <td className="px-4 py-2">{o.ca.toFixed(0)} €</td>
                      <td className="px-4 py-2">
                        {o.sousLicence ? (
                          <>
                            {o.commission.toFixed(0)} €{" "}
                            <span className="text-[var(--muted)]">({Math.round(o.taux * 100)} %)</span>
                          </>
                        ) : (
                          <span className="text-[var(--muted)]">— exploitant</span>
                        )}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>

        <div>
          <h2 className="text-lg font-medium mb-3">Dépenses & marge nette (mois en cours)</h2>
          <DepensesForm
            depensesInitiales={depenses.depenses}
            publiciteInitiale={depenses.publicite}
            commissionMois={commissionMois}
          />
        </div>

        <p className="text-xs text-[var(--muted)]">
          La marge nette ci-dessus est une estimation (commission réseau − dépenses fixes − publicité) : les
          impayés et l&apos;historisation détaillée des versions de prix ne sont pas encore couverts.
        </p>
      </div>
    );
}

function Carte({ titre, valeur }: { titre: string; valeur: string }) {
  return (
    <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4">
      <p className="text-xs text-[var(--muted)] uppercase tracking-wide">{titre}</p>
      <p className="text-2xl font-semibold mt-1">{valeur}</p>
    </div>
  );
}

