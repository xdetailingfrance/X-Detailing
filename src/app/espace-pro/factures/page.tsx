import { redirect } from "next/navigation";
import Link from "next/link";
import { contextePro, contratApplicable, facturesDeLEntreprise, reglementFacture, tableauDeBord } from "@/lib/espacePro";
import { aLaPermissionPro } from "@/lib/permissions";
import { euros } from "@/lib/pro";
import { formatParis, moisParis } from "@/lib/heure";
import { Carte, EtatPaiement, Rubrique, Titre, Vide } from "@/components/pro/ui";
import { Stat } from "@/components/backoffice/ui";

/**
 * Les factures de la société.
 *
 * C'est la seule page que voit le comptable invité : il télécharge tout, et
 * n'approche ni le planning ni la réservation.
 */
export default async function FacturesPro() {
  const ctx = await contextePro();
  if (!ctx) return null;
  if (ctx.role !== "DIRECTION" && !aLaPermissionPro(ctx.role, "factures")) redirect("/espace-pro");

  const contrat = await contratApplicable(ctx.entrepriseId);
  const [factures, bord] = await Promise.all([
    facturesDeLEntreprise(ctx),
    tableauDeBord(ctx, contrat?.tauxTva ?? 0.2),
  ]);

  // Les mois présents dans les factures, du plus récent au plus ancien.
  const mois = [...new Set(factures.map((f) => moisParis(f.dateHeure)))].sort().reverse();

  return (
    <div className="flex flex-col gap-6">
      <Titre titre="Factures" sousTitre="Chaque prestation terminée donne une facture, réglée par virement à échéance." />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat titre="Factures" valeur={String(factures.length)} />
        <Stat titre="Reste à payer" valeur={euros(bord.resteDu)} ton={bord.resteDu > 0 ? "accent" : "positif"} />
        <Stat titre="En retard" valeur={euros(bord.enRetard)} ton={bord.enRetard > 0 ? "negatif" : "positif"} />
        <Stat titre="Ce mois-ci" valeur={euros(bord.htDuMois)} detail={`${euros(bord.ttcDuMois)} TTC`} />
      </div>

      {mois.length > 0 && (
        <Rubrique titre="Relevés mensuels" aide="Le récapitulatif du mois, et toutes ses factures en un document">
          <div className="flex flex-col gap-2">
            {mois.slice(0, 12).map((m) => (
              <Carte key={m} className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-sm font-medium capitalize">
                  {formatParis(new Date(`${m}-15T12:00:00.000Z`), { month: "long", year: "numeric" })}
                </span>
                <span className="flex flex-wrap gap-2">
                  <a href={`/api/pro/releves/${m}`} target="_blank" rel="noreferrer" className="bo-bouton">
                    Relevé PDF
                  </a>
                  <a href={`/api/pro/releves/${m}?format=factures`} className="bo-bouton">
                    Toutes les factures
                  </a>
                  <a href={`/api/pro/releves/${m}?format=csv`} className="bo-bouton">
                    Export CSV
                  </a>
                </span>
              </Carte>
            ))}
          </div>
        </Rubrique>
      )}

      <Rubrique titre="Détail">
        {factures.length === 0 ? (
          <Vide>Aucune facture pour l&apos;instant. La première suivra votre première prestation.</Vide>
        ) : (
          <div className="flex flex-col gap-2">
            {factures.map((facture) => {
              const reglement = reglementFacture(facture);
              return (
                <Carte key={facture.id} className="flex flex-wrap items-center justify-between gap-3">
                  <span className="flex min-w-0 flex-col">
                    <span className="font-medium tabular-nums">{facture.numeroFacture}</span>
                    <span className="truncate text-xs text-[var(--muted)]">
                      {formatParis(facture.dateHeure, { dateStyle: "long" })} —{" "}
                      {facture.vehicule.immatriculation ?? "véhicule"} · {facture.pack.nom}
                    </span>
                    {facture.dateEcheance && reglement.reste > 0 && (
                      <span className="text-xs text-[var(--muted)]">
                        Échéance le {formatParis(facture.dateEcheance, { dateStyle: "long" })}
                      </span>
                    )}
                  </span>
                  <span className="flex items-center gap-4">
                    <span className="text-right text-sm tabular-nums">
                      <span className="block font-medium">
                        {euros(facture.prixHt != null ? Number(facture.prixHt) : 0)} HT
                      </span>
                      <span className="block text-xs text-[var(--muted)]">{euros(Number(facture.prixTotal))} TTC</span>
                    </span>
                    <EtatPaiement statut={reglement.statut} />
                    <a
                      href={`/api/pro/factures/${facture.id}/pdf`}
                      target="_blank"
                      rel="noreferrer"
                      className="bo-bouton"
                    >
                      PDF
                    </a>
                  </span>
                </Carte>
              );
            })}
          </div>
        )}
      </Rubrique>

      {aLaPermissionPro(ctx.role === "DIRECTION" ? "PRO_RESPONSABLE" : ctx.role, "planning") && (
        <p className="text-xs text-[var(--muted)]">
          Une question sur une facture ?{" "}
          <Link href="/espace-pro/contrat" className="text-[var(--accent-clair)]">
            Les conditions de règlement sont dans votre contrat.
          </Link>
        </p>
      )}
    </div>
  );
}
