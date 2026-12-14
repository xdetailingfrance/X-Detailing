import Link from "next/link";
import {
  contextePro,
  contratApplicable,
  entrepriseDuContexte,
  notificationsDe,
  prochainsRendezVous,
  tableauDeBord,
} from "@/lib/espacePro";
import { PERMISSIONS_PRO } from "@/lib/permissions";
import { euros, LIBELLE_STATUT_ENTREPRISE } from "@/lib/pro";
import { libelleDateHeure } from "@/lib/heure";
import { libelleMois } from "@/lib/comptabilite";
import { Carte, EtatRdv, Rubrique, Titre, Vide } from "@/components/pro/ui";
import { Stat } from "@/components/backoffice/ui";

/**
 * L'accueil de l'espace : ce qui arrive, et ce que ça coûte ce mois-ci.
 *
 * Un seul geste y est mis en avant — réserver. C'est celui que le client
 * vient faire neuf fois sur dix.
 */
export default async function AccueilPro() {
  const ctx = await contextePro();
  if (!ctx) return null;

  const [entreprise, contrat] = await Promise.all([entrepriseDuContexte(ctx), contratApplicable(ctx.entrepriseId)]);
  if (!entreprise) return null;

  const permissions = ctx.role === "DIRECTION" ? PERMISSIONS_PRO.PRO_RESPONSABLE : PERMISSIONS_PRO[ctx.role];
  const [bord, prochains, notifications] = await Promise.all([
    tableauDeBord(ctx, contrat?.tauxTva ?? 0.2),
    permissions.includes("planning") ? prochainsRendezVous(ctx, 5) : Promise.resolve([]),
    notificationsDe(ctx.utilisateurId, 5),
  ]);

  return (
    <div className="flex flex-col gap-8">
      <Titre
        titre={`Bonjour, ${entreprise.raisonSociale}`}
        sousTitre={
          entreprise.statut === "ACTIVE"
            ? "Votre espace est actif."
            : `Espace ${LIBELLE_STATUT_ENTREPRISE[entreprise.statut].toLowerCase()} — la réservation est fermée pour le moment.`
        }
      />

      {permissions.includes("reserver") && entreprise.statut === "ACTIVE" && contrat && (
        <Link
          href="/espace-pro/reserver"
          className="group flex items-center justify-between gap-4 rounded-2xl border border-[var(--accent)]/40 bg-[linear-gradient(120deg,rgba(109,40,217,0.22),rgba(20,20,28,0.6))] p-6 transition-colors hover:border-[var(--accent)]"
        >
          <span>
            <span className="block text-xl font-semibold">Réserver un lavage</span>
            <span className="mt-1 block text-sm text-[var(--muted)]">
              Créneau, véhicule, prestation — moins de trente secondes.
            </span>
          </span>
          <span className="text-2xl text-[var(--accent-clair)] transition-transform group-hover:translate-x-1">→</span>
        </Link>
      )}

      <Rubrique titre="Ce mois-ci" aide={libelleMois(bord.mois)}>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat titre="Véhicules" valeur={String(bord.vehiculesDuMois)} />
          <Stat titre="Total HT" valeur={euros(bord.htDuMois)} ton="accent" detail={`${euros(bord.ttcDuMois)} TTC`} />
          <Stat
            titre="Reste à payer"
            valeur={euros(bord.resteDu)}
            ton={bord.resteDu > 0 ? "normal" : "positif"}
            detail={`${bord.facturesEnAttente} facture${bord.facturesEnAttente > 1 ? "s" : ""} en attente`}
          />
          <Stat
            titre="En retard"
            valeur={euros(bord.enRetard)}
            ton={bord.enRetard > 0 ? "negatif" : "positif"}
            detail={bord.enRetard > 0 ? "À régler au plus vite" : "Rien en retard"}
          />
        </div>
      </Rubrique>

      {permissions.includes("planning") && (
        <Rubrique
          titre="Prochains rendez-vous"
          aide={<Link href="/espace-pro/rendez-vous" className="text-[var(--accent-clair)]">Tout voir</Link>}
        >
          {prochains.length === 0 ? (
            <Vide>Aucun rendez-vous à venir. Le bouton ci-dessus vous en pose un en quelques secondes.</Vide>
          ) : (
            <div className="flex flex-col gap-2">
              {prochains.map((rdv) => (
                <Link
                  key={rdv.id}
                  href={`/espace-pro/rendez-vous/${rdv.id}`}
                  className="bo-creneau flex flex-wrap items-center justify-between gap-3 rounded-xl p-3"
                >
                  <span className="flex min-w-0 flex-col">
                    <span className="font-medium">{libelleDateHeure(rdv.dateHeure)}</span>
                    <span className="truncate text-xs text-[var(--muted)]">
                      {rdv.vehicule.immatriculation ?? "Véhicule"}
                      {rdv.vehicule.modele ? ` · ${rdv.vehicule.modele}` : ""} — {rdv.pack.nom}
                    </span>
                  </span>
                  <EtatRdv statut={rdv.statut} />
                </Link>
              ))}
            </div>
          )}
        </Rubrique>
      )}

      {notifications.length > 0 && (
        <Rubrique titre="Informations">
          <div className="flex flex-col gap-2">
            {notifications.map((n) => (
              <Carte key={n.id} className={n.lu ? "opacity-60" : ""}>
                <p className="text-sm font-medium">{n.titre}</p>
                {n.corps && <p className="mt-1 text-xs text-[var(--muted)]">{n.corps}</p>}
              </Carte>
            ))}
          </div>
        </Rubrique>
      )}
    </div>
  );
}
