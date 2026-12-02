import type { StatutRendezVous } from "@/lib/types";

/**
 * Les quatre états qu'un gérant veut lire.
 *
 * Le workflow en compte douze, et il y a une raison : la route, les photos
 * avant, le lavage, les photos après, le paiement sont des étapes distinctes
 * qui protègent en cas de litige. Mais personne n'a besoin de savoir, en
 * regardant un planning, que la prestation en est aux « photos après ».
 *
 * On REGROUPE ici, on ne remplace rien : les statuts détaillés restent en
 * base et pilotent l'application opérateur.
 */
export type EtatSimple = "CONFIRME" | "EN_COURS" | "TERMINE" | "ANNULE" | "EN_ATTENTE";

const REGROUPEMENT: Record<StatutRendezVous, EtatSimple> = {
  EN_ATTENTE: "EN_ATTENTE",
  CONFIRME: "CONFIRME",
  EN_ROUTE: "EN_COURS",
  ARRIVE: "EN_COURS",
  CONTROLE: "EN_COURS",
  PHOTOS_AVANT: "EN_COURS",
  LAVAGE: "EN_COURS",
  PHOTOS_APRES: "EN_COURS",
  PAIEMENT: "EN_COURS",
  EN_COURS: "EN_COURS",
  TERMINE: "TERMINE",
  ANNULE: "ANNULE",
};

export const LIBELLE_ETAT: Record<EtatSimple, string> = {
  EN_ATTENTE: "En attente",
  CONFIRME: "Confirmé",
  EN_COURS: "En cours",
  TERMINE: "Terminé",
  ANNULE: "Annulé",
};

/** Couleur de pastille, par état. */
export const COULEUR_ETAT: Record<EtatSimple, string> = {
  EN_ATTENTE: "var(--muted)",
  CONFIRME: "var(--accent)",
  EN_COURS: "var(--warning)",
  TERMINE: "var(--success)",
  ANNULE: "var(--danger)",
};

export function etatSimple(statut: StatutRendezVous): EtatSimple {
  return REGROUPEMENT[statut] ?? "EN_ATTENTE";
}

/** Le détail reste accessible : il explique où en est exactement la tournée. */
export const LIBELLE_STATUT_DETAILLE: Record<StatutRendezVous, string> = {
  EN_ATTENTE: "En attente",
  CONFIRME: "Confirmé",
  EN_ROUTE: "En route",
  ARRIVE: "Arrivé",
  CONTROLE: "Contrôle",
  PHOTOS_AVANT: "Photos avant",
  LAVAGE: "Lavage",
  PHOTOS_APRES: "Photos après",
  PAIEMENT: "Paiement",
  EN_COURS: "En cours",
  TERMINE: "Terminé",
  ANNULE: "Annulé",
};
