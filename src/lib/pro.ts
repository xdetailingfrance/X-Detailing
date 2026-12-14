/**
 * Règles de l'Espace Pro, sans base de données.
 *
 * Ce fichier n'importe rien du serveur : les formulaires du navigateur
 * annoncent le même prix et les mêmes délais que les routes qui les
 * appliquent. Les lectures et les écritures sont dans src/lib/espacePro.ts.
 *
 * Trois règles gouvernent le reste :
 *
 * 1. Le professionnel raisonne en HT, l'application en TTC. Le contrat
 *    porte donc des prix HT, et le TTC s'en déduit une fois, ici. Le TTC
 *    reste la colonne que lisent la comptabilité, les indicateurs et la
 *    commission : il n'y a pas deux vérités.
 * 2. Le prix est figé à la réservation. Une grille modifiée plus tard ne
 *    rétroagit jamais sur un rendez-vous déjà pris.
 * 3. Le pro ne modifie rien de ce qui le facture. Il réserve, il consulte.
 */
import type { RoleUtilisateur } from "@/lib/types";

/** Les trois rôles qui appartiennent à une société cliente. */
export const ROLES_PRO = ["PRO_RESPONSABLE", "PRO_UTILISATEUR", "PRO_COMPTABLE"] as const;

export type RolePro = (typeof ROLES_PRO)[number];

export function estRolePro(role: RoleUtilisateur): role is RolePro {
  return (ROLES_PRO as readonly string[]).includes(role);
}

export type StatutEntreprise = "EN_ATTENTE" | "ACTIVE" | "SUSPENDUE";
export type StatutContrat = "BROUILLON" | "EN_TEST" | "ENVOYE" | "ACTIF" | "SUSPENDU" | "TERMINE";
export type ModeValidationRdv = "AUTOMATIQUE" | "MANUELLE";
export type StatutPaiementFacture = "A_PAYER" | "EN_RETARD" | "PARTIEL" | "PAYEE";

export const LIBELLE_STATUT_ENTREPRISE: Record<StatutEntreprise, string> = {
  EN_ATTENTE: "En attente",
  ACTIVE: "Active",
  SUSPENDUE: "Suspendue",
};

export const LIBELLE_STATUT_CONTRAT: Record<StatutContrat, string> = {
  BROUILLON: "Brouillon",
  EN_TEST: "Période de test",
  ENVOYE: "Envoyé",
  ACTIF: "Signé et actif",
  SUSPENDU: "Suspendu",
  TERMINE: "Terminé",
};

export const LIBELLE_STATUT_PAIEMENT: Record<StatutPaiementFacture, string> = {
  A_PAYER: "À payer",
  EN_RETARD: "En retard",
  PARTIEL: "Partiellement payée",
  PAYEE: "Payée",
};

/** Durées d'engagement proposées. « Sans engagement » = null. */
export const DUREES_ENGAGEMENT = [3, 6, 12, 24, 36] as const;

/** Les seules pénalités d'annulation que le contrat peut porter. */
export const POURCENTAGES_ANNULATION = [0, 50, 100] as const;

// --- TVA -------------------------------------------------------------------

export type Ventilation = { ht: number; tva: number; ttc: number; taux: number };

const centimes = (valeur: number) => Math.round(valeur * 100) / 100;

/**
 * Ventile un prix HT au taux du contrat.
 *
 * Le TTC est arrondi une seule fois, et la TVA s'en déduit par
 * soustraction : ainsi HT + TVA retombe toujours exactement sur le TTC, et
 * la facture ne dérive pas d'un centime quand on additionne ses lignes.
 */
export function ventilerHt(ht: number, taux: number): Ventilation {
  const htArrondi = centimes(ht);
  const ttc = centimes(htArrondi * (1 + taux));
  return { ht: htArrondi, tva: centimes(ttc - htArrondi), ttc, taux };
}

/** Somme de plusieurs montants HT, ventilée une fois sur le total. */
export function ventilerLignes(lignesHt: number[], taux: number): Ventilation {
  return ventilerHt(
    lignesHt.reduce((total, ligne) => total + ligne, 0),
    taux
  );
}

/**
 * Prix HT d'une ligne de grille, remise de durée comprise.
 *
 * La remise associée à l'engagement s'applique à la grille, pas au total :
 * c'est un prix contractuel, et c'est lui que le pro doit retrouver sur sa
 * facture, ligne à ligne.
 */
export function prixApresRemiseDuree(prixHt: number, remisePourcent: number): number {
  const remise = Math.min(100, Math.max(0, remisePourcent));
  return centimes(prixHt * (1 - remise / 100));
}

// --- Contrat ---------------------------------------------------------------

export type ReglesContrat = {
  statut: StatutContrat;
  dateFin: Date | null;
  finTest: Date | null;
  modeValidation: ModeValidationRdv;
  delaiMinHeures: number;
  horizonJours: number;
  annulationGratuiteHeures: number;
  annulationPourcent: number;
  echeanceJours: number;
  tauxTva: number;
  remiseDureePourcent: number;
};

/**
 * Un contrat en test ouvre les mêmes droits qu'un contrat signé : un pro en
 * période d'essai travaille normalement. La signature n'est pas une
 * condition pour réserver — c'est écrit noir sur blanc au cahier des
 * charges, et c'est ce qui permet de démarrer un client en deux jours.
 */
export function contratPermetDeReserver(contrat: Pick<ReglesContrat, "statut">): boolean {
  return contrat.statut === "ACTIF" || contrat.statut === "EN_TEST";
}

/** Jours restants avant la fin du contrat, ou null s'il n'en a pas. */
export function joursAvantFin(dateFin: Date | null, maintenant = new Date()): number | null {
  if (!dateFin) return null;
  return Math.ceil((dateFin.getTime() - maintenant.getTime()) / 86400000);
}

/** Date de fin calculée depuis la durée d'engagement. */
export function finDEngagement(dateDebut: Date, dureeMois: number | null): Date | null {
  if (!dureeMois) return null;
  const fin = new Date(dateDebut.getTime());
  fin.setUTCMonth(fin.getUTCMonth() + dureeMois);
  fin.setUTCDate(fin.getUTCDate() - 1);
  return fin;
}

export type RefusReservation =
  | "ESPACE_INACTIF"
  | "CONTRAT_ABSENT"
  | "CONTRAT_FERME"
  | "DELAI_TROP_COURT"
  | "HORIZON_DEPASSE";

export const MOTIF_REFUS: Record<RefusReservation, string> = {
  ESPACE_INACTIF: "Votre espace n'est pas encore activé.",
  CONTRAT_ABSENT: "Aucun contrat n'est en cours sur votre espace.",
  CONTRAT_FERME: "Votre contrat ne permet plus de réserver.",
  DELAI_TROP_COURT: "Ce créneau est trop proche : demandez un rendez-vous urgent.",
  HORIZON_DEPASSE: "Ce créneau est au-delà de la période réservable.",
};

/**
 * Le pro peut-il poser CE créneau ?
 *
 * Rendu comme un motif et non comme un booléen : l'écran doit pouvoir dire
 * pourquoi, et proposer la demande de rendez-vous urgent quand c'est le
 * délai qui bloque.
 */
export function refusDeReservation(
  entreprise: { statut: StatutEntreprise },
  contrat: Pick<ReglesContrat, "statut" | "delaiMinHeures" | "horizonJours"> | null,
  creneau: Date,
  maintenant = new Date()
): RefusReservation | null {
  if (entreprise.statut !== "ACTIVE") return "ESPACE_INACTIF";
  if (!contrat) return "CONTRAT_ABSENT";
  if (!contratPermetDeReserver(contrat)) return "CONTRAT_FERME";
  const heures = (creneau.getTime() - maintenant.getTime()) / 3600000;
  if (heures < contrat.delaiMinHeures) return "DELAI_TROP_COURT";
  if (heures > contrat.horizonJours * 24) return "HORIZON_DEPASSE";
  return null;
}

/**
 * Pourcentage facturé si le pro annule maintenant.
 *
 * Gratuit jusqu'à N heures avant le créneau ; au-delà, le pourcentage prévu
 * au contrat. Un contrat à 0 % laisse l'annulation libre jusqu'au bout.
 */
export function penaliteAnnulation(
  contrat: Pick<ReglesContrat, "annulationGratuiteHeures" | "annulationPourcent">,
  creneau: Date,
  maintenant = new Date()
): number {
  const heures = (creneau.getTime() - maintenant.getTime()) / 3600000;
  return heures >= contrat.annulationGratuiteHeures ? 0 : contrat.annulationPourcent;
}

/** Le pro peut-il encore déplacer ou annuler lui-même ce rendez-vous ? */
export function modificationLibre(
  contrat: Pick<ReglesContrat, "annulationGratuiteHeures">,
  creneau: Date,
  maintenant = new Date()
): boolean {
  return (creneau.getTime() - maintenant.getTime()) / 3600000 >= contrat.annulationGratuiteHeures;
}

// --- Facture ---------------------------------------------------------------

/** Date limite de règlement, à compter de la date de facture. */
export function dateEcheance(emiseLe: Date, echeanceJours: number): Date {
  const echeance = new Date(emiseLe.getTime());
  echeance.setUTCDate(echeance.getUTCDate() + Math.max(0, echeanceJours));
  return echeance;
}

/**
 * Où en est le règlement d'une facture.
 *
 * Calculé, jamais saisi : un statut posé à la main se désynchronise du
 * premier versement enregistré. Une facture entièrement payée reste payée,
 * même en retard — le retard n'a plus d'objet une fois l'argent reçu.
 */
export function statutPaiement(
  total: number,
  encaisse: number,
  echeance: Date | null,
  maintenant = new Date()
): StatutPaiementFacture {
  if (centimes(encaisse) >= centimes(total)) return "PAYEE";
  if (echeance && echeance.getTime() < maintenant.getTime()) return "EN_RETARD";
  if (encaisse > 0) return "PARTIEL";
  return "A_PAYER";
}

/** Jours de retard, ou 0 si la facture n'est pas échue. */
export function joursDeRetard(echeance: Date | null, maintenant = new Date()): number {
  if (!echeance) return 0;
  return Math.max(0, Math.floor((maintenant.getTime() - echeance.getTime()) / 86400000));
}

/**
 * Les relances dues pour une facture, en jours relatifs à l'échéance.
 *
 * J-3 prévient, J+1, J+7 et J+15 relancent. La liste est ici pour que le
 * cron et l'écran de réglages disent la même chose.
 */
export const JALONS_RELANCE = [-3, 1, 7, 15] as const;

export function jalonRelanceDuJour(echeance: Date, maintenant = new Date()): number | null {
  const jours = Math.floor((maintenant.getTime() - echeance.getTime()) / 86400000);
  return (JALONS_RELANCE as readonly number[]).includes(jours) ? jours : null;
}

// --- Véhicules -------------------------------------------------------------

/**
 * Plaque au format français AA-123-AA, saisie en minuscules, avec ou sans
 * tirets. Une plaque mal formée n'est pas refusée : elle est conservée
 * telle quelle en majuscules, parce qu'un véhicule de collection, un W
 * garage ou une plaque étrangère existent aussi.
 */
export function normaliserPlaque(valeur: string): string {
  const brut = valeur.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const francaise = /^([A-Z]{2})(\d{3})([A-Z]{2})$/.exec(brut);
  if (francaise) return `${francaise[1]}-${francaise[2]}-${francaise[3]}`;
  return valeur.toUpperCase().trim();
}

/** Vrai pour une plaque au format AA-123-AA. */
export function plaqueFrancaise(valeur: string): boolean {
  return /^[A-Z]{2}-\d{3}-[A-Z]{2}$/.test(normaliserPlaque(valeur));
}

/**
 * SIRET : 14 chiffres. La clé de Luhn n'est pas vérifiée — les SIRET de La
 * Poste ne la respectent pas, et refuser un client réel au nom d'un
 * algorithme serait absurde.
 */
export function normaliserSiret(valeur: string): string {
  return valeur.replace(/\D/g, "");
}

export function siretValide(valeur: string): boolean {
  return /^\d{14}$/.test(normaliserSiret(valeur));
}

// --- Affichage -------------------------------------------------------------

export function euros(montant: number): string {
  return `${montant.toFixed(2).replace(".", ",")} €`;
}

/** « 110,00 € HT · 132,00 € TTC », la façon dont un pro lit un prix. */
export function prixHtTtc(ventilation: Ventilation): string {
  return `${euros(ventilation.ht)} HT · ${euros(ventilation.ttc)} TTC`;
}
