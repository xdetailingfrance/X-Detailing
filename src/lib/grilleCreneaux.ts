/*
 * Les heures de départ proposées à la réservation, par jour de semaine.
 *
 * Elles étaient écrites en dur. Une activité qui change ses horaires ne
 * devrait pas attendre un déploiement : la grille vit en base, et le
 * back-office la règle.
 *
 * Un jour sans aucune heure est un jour FERMÉ. Il n'existe pas de repli
 * silencieux sur d'anciennes valeurs : si l'écran annonce « aucun départ le
 * dimanche », le site n'en vend aucun.
 */
import { db, type Tx } from "@/lib/db";

/** Indexée par jour de semaine : 0 = dimanche, 6 = samedi. */
export type Grille = Record<number, string[]>;

export const JOURS_SEMAINE = [
  { numero: 1, nom: "Lundi" },
  { numero: 2, nom: "Mardi" },
  { numero: 3, nom: "Mercredi" },
  { numero: 4, nom: "Jeudi" },
  { numero: 5, nom: "Vendredi" },
  { numero: 6, nom: "Samedi" },
  { numero: 0, nom: "Dimanche" },
];

const FORMAT_HEURE = /^([01]\d|2[0-3]):[0-5]\d$/;
/** Garde-fou : au-delà, c'est une saisie en boucle, pas une journée de travail. */
const MAX_PAR_JOUR = 12;

export type ResultatGrille<T> = { ok: true; valeur: T } | { ok: false; erreur: string };

export function grilleVide(): Grille {
  return { 0: [], 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] };
}

export async function lireGrille(tx: Tx = db): Promise<Grille> {
  const lignes = await tx.creneauHoraire.findMany({
    orderBy: [{ jourSemaine: "asc" }, { heure: "asc" }],
    select: { jourSemaine: true, heure: true },
  });
  const grille = grilleVide();
  for (const l of lignes) grille[l.jourSemaine]?.push(l.heure);
  return grille;
}

export async function heuresDuJourSemaine(jourSemaine: number, tx: Tx = db): Promise<string[]> {
  const lignes = await tx.creneauHoraire.findMany({
    where: { jourSemaine },
    orderBy: { heure: "asc" },
    select: { heure: true },
  });
  return lignes.map((l) => l.heure);
}

/** Nettoie une liste saisie : format, doublons, ordre. */
function normaliser(heures: unknown): ResultatGrille<string[]> {
  if (!Array.isArray(heures)) return { ok: false, erreur: "Liste d'heures invalide." };
  const propres = new Set<string>();
  for (const brut of heures) {
    const heure = String(brut).trim();
    if (!FORMAT_HEURE.test(heure)) return { ok: false, erreur: `« ${heure} » n'est pas une heure valide (HH:mm).` };
    propres.add(heure);
  }
  if (propres.size > MAX_PAR_JOUR) {
    return { ok: false, erreur: `${MAX_PAR_JOUR} départs par jour au maximum.` };
  }
  return { ok: true, valeur: [...propres].sort() };
}

/**
 * Remplace les heures d'un jour.
 *
 * Les plages réservées aux professionnels sont accrochées à une heure : si
 * cette heure disparaît, la plage n'a plus d'objet. On l'efface plutôt que
 * de la laisser dormir — sinon, le jour où l'heure reviendrait, elle
 * ressusciterait en créneau réservé que plus personne n'a décidé.
 */
export async function enregistrerJour(
  jourSemaine: number,
  heures: unknown
): Promise<ResultatGrille<{ heures: string[]; plagesProEffacees: number }>> {
  if (!Number.isInteger(jourSemaine) || jourSemaine < 0 || jourSemaine > 6) {
    return { ok: false, erreur: "Jour de semaine invalide." };
  }
  const propres = normaliser(heures);
  if (!propres.ok) return propres;

  const plagesProEffacees = await db.$transaction(async (tx) => {
    await tx.creneauHoraire.deleteMany({ where: { jourSemaine } });
    if (propres.valeur.length > 0) {
      await tx.creneauHoraire.createMany({
        data: propres.valeur.map((heure) => ({ jourSemaine, heure })),
      });
    }
    const orphelines = await tx.plageReserveePro.deleteMany({
      where: { jourSemaine, heure: { notIn: propres.valeur } },
    });
    return orphelines.count;
  });

  return { ok: true, valeur: { heures: propres.valeur, plagesProEffacees } };
}

/** La même liste pour les sept jours : « désormais c'est 9h30 et 14h30 ». */
export async function appliquerATouteLaSemaine(
  heures: unknown
): Promise<ResultatGrille<{ heures: string[]; plagesProEffacees: number }>> {
  const propres = normaliser(heures);
  if (!propres.ok) return propres;
  let effacees = 0;
  for (const { numero } of JOURS_SEMAINE) {
    const r = await enregistrerJour(numero, propres.valeur);
    if (!r.ok) return r;
    effacees += r.valeur.plagesProEffacees;
  }
  return { ok: true, valeur: { heures: propres.valeur, plagesProEffacees: effacees } };
}

/** « 08:30 » → « 8h30 », « 15:00 » → « 15h ». */
export function formaterHeure(heure: string): string {
  const [h, m] = heure.split(":");
  return m === "00" ? `${Number(h)}h` : `${Number(h)}h${m}`;
}

/**
 * Toutes les heures de la semaine, sans doublon.
 *
 * Les plannings hebdomadaires ont besoin d'une seule colonne d'heures pour
 * sept jours : si le samedi part à 9h et le lundi à 8h30, la grille doit
 * montrer les deux lignes, sans quoi un rendez-vous n'aurait nulle part où
 * s'afficher.
 */
export function heuresDeLaSemaine(grille: Grille): string[] {
  return [...new Set(Object.values(grille).flat())].sort();
}

/**
 * La grille en français, pour les conditions générales.
 *
 * Elle se lit à partir de la base et non d'une phrase recopiée : des
 * conditions générales qui annoncent des horaires que le site ne pratique
 * plus sont un engagement faux.
 */
export function phraseGrille(grille: Grille): string {
  const groupes: { jours: string[]; heures: string[] }[] = [];
  for (const { numero, nom } of JOURS_SEMAINE) {
    const heures = grille[numero] ?? [];
    const dernier = groupes.at(-1);
    if (dernier && dernier.heures.join() === heures.join()) dernier.jours.push(nom.toLowerCase());
    else groupes.push({ jours: [nom.toLowerCase()], heures });
  }
  const liste = (mots: string[]) =>
    mots.length <= 1 ? (mots[0] ?? "") : `${mots.slice(0, -1).join(", ")} et ${mots.at(-1)}`;
  return groupes
    .map(({ jours, heures }) => {
      // Trois jours de suite ou plus se disent « du lundi au vendredi » ; en
      // deçà, chaque jour garde son article : « le samedi et le dimanche ».
      const quand = jours.length >= 3 ? `du ${jours[0]} au ${jours.at(-1)}` : liste(jours.map((j) => `le ${j}`));
      return heures.length === 0
        ? `fermé ${quand}`
        : `${liste(heures.map(formaterHeure))} ${quand}`;
    })
    .join(", ");
}
