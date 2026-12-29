/*
 * Jours et créneaux où un opérateur ne travaille pas : congés, repos,
 * rendez-vous personnel.
 *
 * Un blocage retire l'opérateur du calcul des créneaux (src/lib/
 * disponibilites.ts) et de l'affectation (src/lib/affectation.ts). Il ne
 * touche jamais aux rendez-vous déjà pris : un client à qui on a promis une
 * heure reste sur le planning, et c'est à l'humain de le déplacer. Poser un
 * congé par-dessus annulerait une parole donnée.
 */
import { db, type Tx } from "@/lib/db";
import { dateParis, decalerJour, heureParis, jourParis } from "@/lib/heure";

export type Indisponibilite = {
  id: string;
  /** « YYYY-MM-DD ». */
  jour: string;
  /** Heure de départ bloquée, ou null pour la journée entière. */
  heure: string | null;
  motif: string | null;
};

export type ResultatIndispo<T> = { ok: true; valeur: T } | { ok: false; erreur: string };

const FORMAT_JOUR = /^\d{4}-\d{2}-\d{2}$/;
const FORMAT_HEURE = /^\d{2}:\d{2}$/;
/** Clé d'une journée entière dans les ensembles d'heures bloquées. */
export const JOURNEE_ENTIERE = "*";

/*
 * La colonne est un DATE : elle ne porte pas d'heure. On l'écrit et on la
 * relit à minuit UTC, jamais à minuit Paris — « 2026-12-29T00:00+01:00 »
 * vaut le 28 à 23h UTC, et Postgres rangerait le congé la veille.
 */
function versDate(jour: string): Date {
  return new Date(`${jour}T00:00:00.000Z`);
}

function versJour(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function lire(ligne: { id: string; jour: Date; heure: string | null; motif: string | null }): Indisponibilite {
  return { id: ligne.id, jour: versJour(ligne.jour), heure: ligne.heure, motif: ligne.motif };
}

/** Les blocages d'un opérateur, du jour donné (inclus) à la fin de l'horizon. */
export async function indisponibilitesOperateur(
  operateurId: string,
  depuis: string,
  jusqua?: string
): Promise<Indisponibilite[]> {
  if (!FORMAT_JOUR.test(depuis)) return [];
  const lignes = await db.indisponibilite.findMany({
    where: {
      operateurId,
      jour: { gte: versDate(depuis), ...(jusqua && FORMAT_JOUR.test(jusqua) ? { lte: versDate(jusqua) } : {}) },
    },
    orderBy: [{ jour: "asc" }, { heure: "asc" }],
    select: { id: true, jour: true, heure: true, motif: true },
  });
  return lignes.map(lire);
}

/**
 * Les heures bloquées d'un jour, par opérateur.
 *
 * Une seule requête pour toute l'équipe : le calcul des créneaux boucle sur
 * les heures et ne doit pas interroger la base à chaque tour.
 */
export async function blocagesDuJour(jour: string, tx: Tx = db): Promise<Map<string, Set<string>>> {
  const parOperateur = new Map<string, Set<string>>();
  if (!FORMAT_JOUR.test(jour)) return parOperateur;
  const lignes = await tx.indisponibilite.findMany({
    where: { jour: versDate(jour) },
    select: { operateurId: true, heure: true },
  });
  for (const ligne of lignes) {
    const heures = parOperateur.get(ligne.operateurId) ?? new Set<string>();
    heures.add(ligne.heure ?? JOURNEE_ENTIERE);
    parOperateur.set(ligne.operateurId, heures);
  }
  return parOperateur;
}

export function estBloque(blocages: Map<string, Set<string>>, operateurId: string, heure: string): boolean {
  const heures = blocages.get(operateurId);
  if (!heures) return false;
  return heures.has(JOURNEE_ENTIERE) || heures.has(heure);
}

/** Pour l'affectation, qui raisonne sur un instant et non sur une grille. */
export async function operateurIndisponible(operateurId: string, dateHeure: Date, tx: Tx = db): Promise<boolean> {
  const lignes = await tx.indisponibilite.findMany({
    where: { operateurId, jour: versDate(jourParis(dateHeure)) },
    select: { heure: true },
  });
  const heure = heureParis(dateHeure);
  return lignes.some((l) => l.heure === null || l.heure === heure);
}

/**
 * Pose un blocage.
 *
 * Les rendez-vous déjà placés ne sont pas touchés : le compte est renvoyé
 * pour que l'écran le dise, parce qu'un congé posé sur un client qui attend
 * se règle par un appel, pas par une case cochée.
 */
export async function poserIndisponibilite(donnees: {
  operateurId: string;
  jour: string;
  heure?: string | null;
  motif?: string | null;
}): Promise<ResultatIndispo<{ id: string; rendezVousPlaces: number }>> {
  const { operateurId, jour } = donnees;
  const heure = donnees.heure ?? null;
  if (!FORMAT_JOUR.test(jour)) return { ok: false, erreur: "Jour invalide." };
  if (heure !== null && !FORMAT_HEURE.test(heure)) return { ok: false, erreur: "Heure invalide." };
  const operateur = await db.operateur.count({ where: { id: operateurId } });
  if (operateur === 0) return { ok: false, erreur: "Opérateur inconnu." };

  // Les bornes du jour en heure de Paris, comme partout ailleurs : un RDV de
  // 8h30 appartient au jour qu'affiche le planning, pas à celui d'UTC.
  const rendezVousDuJour = await db.rendezVous.findMany({
    where: {
      operateurId,
      statut: { not: "ANNULE" },
      dateHeure: { gte: dateParis(jour), lt: dateParis(decalerJour(jour, 1)) },
    },
    select: { dateHeure: true },
  });
  const rendezVousPlaces =
    heure === null ? rendezVousDuJour.length : rendezVousDuJour.filter((r) => heureParis(r.dateHeure) === heure).length;

  try {
    const ligne = await db.indisponibilite.create({
      data: { operateurId, jour: versDate(jour), heure, motif: donnees.motif?.trim() || null },
      select: { id: true },
    });
    return { ok: true, valeur: { id: ligne.id, rendezVousPlaces } };
  } catch {
    return { ok: false, erreur: "Ce blocage existe déjà." };
  }
}

/** Retire un blocage. `operateurId` limite le retrait à ses propres jours. */
export async function retirerIndisponibilite(
  id: string,
  operateurId?: string
): Promise<ResultatIndispo<{ efface: true }>> {
  const efface = await db.indisponibilite.deleteMany({
    where: { id, ...(operateurId ? { operateurId } : {}) },
  });
  if (efface.count === 0) return { ok: false, erreur: "Ce blocage n'existe pas." };
  return { ok: true, valeur: { efface: true } };
}
