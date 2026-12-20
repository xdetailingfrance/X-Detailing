import { db, type Tx } from "@/lib/db";
import type { RendezVous } from "@/lib/types";

/**
 * Commission de licence X Detailing.
 *
 * Le taux était écrit en dur à 18 % dans la page Finances et appliqué à
 * toutes les prestations — y compris celles réalisées par le gérant
 * lui-même. Une licence ne se prélève pas sur son propre travail : les
 * montants affichés étaient faux, à la hausse, et c'est sur eux que se
 * calculait la marge.
 *
 * Trois niveaux, du plus précis au plus général :
 *   1. l'opérateur n'est pas sous licence  → 0 %
 *   2. l'opérateur a son propre taux        → ce taux
 *   3. sinon                                → le taux par défaut des réglages
 * et un interrupteur général qui met tout à zéro, sauf la part des licenciés
 * du réseau, convenue avec chacun.
 */

export type Reglages = {
  commissionActive: boolean;
  tauxCommissionDefaut: number;
};

export async function lireReglages(tx: Tx = db): Promise<Reglages> {
  const ligne = await tx.reglages.findUnique({ where: { verrou: 1 } });
  // La ligne est créée par la migration ; ce repli couvre une base restaurée
  // sans elle plutôt que de faire tomber toute la page Finances.
  if (!ligne) return { commissionActive: true, tauxCommissionDefaut: 0.18 };
  return {
    commissionActive: ligne.commissionActive,
    tauxCommissionDefaut: ligne.tauxCommissionDefaut.toNumber(),
  };
}

export type OperateurCommission = {
  sousLicence: boolean;
  tauxCommission: number;
  /** Licencié du réseau : son taux vient de son contrat. */
  licencie?: boolean;
};

/** Taux applicable à une prestation, en tenant compte de tout. */
export function tauxApplicable(
  operateur: OperateurCommission | null,
  reglages: Reglages
): number {
  if (!reglages.commissionActive && !operateur?.licencie) return 0;
  // Pas d'opérateur rattaché : la prestation est faite en interne.
  if (!operateur) return 0;
  if (!operateur.sousLicence) return 0;
  const taux = operateur.tauxCommission;
  return Number.isFinite(taux) && taux >= 0 ? taux : reglages.tauxCommissionDefaut;
}

/**
 * Fige le taux et le montant sur le rendez-vous, à la clôture.
 *
 * Sans ce gel, modifier le taux demain recalculerait les commissions
 * passées : les rapports d'un mois déjà clos changeraient après coup.
 */
export async function figerCommission(rdv: RendezVous, tx: Tx = db): Promise<void> {
  const [reglages, operateur] = await Promise.all([
    lireReglages(tx),
    rdv.operateurId
      ? tx.operateur.findUnique({
          where: { id: rdv.operateurId },
          select: { sousLicence: true, tauxCommission: true, licencie: { select: { id: true } } },
        })
      : Promise.resolve(null),
  ]);

  const taux = tauxApplicable(
    operateur ? { sousLicence: operateur.sousLicence, tauxCommission: operateur.tauxCommission.toNumber(), licencie: Boolean(operateur.licencie) } : null,
    reglages
  );
  rdv.tauxCommission = taux;
  rdv.commissionMontant = Math.round(rdv.prixTotal * taux * 100) / 100;
}

/**
 * Commission d'une prestation déjà clôturée.
 *
 * Les dossiers antérieurs au gel n'ont pas de taux enregistré : on les
 * laisse à zéro plutôt que de leur appliquer le taux du jour, qui serait
 * une invention rétroactive.
 */
export function commissionDe(rdv: { commissionMontant?: number | null }): number {
  return rdv.commissionMontant ?? 0;
}
