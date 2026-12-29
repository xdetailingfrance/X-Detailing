// Créneaux réellement disponibles pour la réservation en ligne. Les heures
// de départ sont celles du site X Detailing (8h30, 11h30, 15h ; le samedi
// 9h et 12h ; le dimanche un seul départ à 10h), en heure de Paris ;
// chacune n'est
// proposée que si, à cette heure, il reste au moins un opérateur libre
// pendant toute la durée du pack (marge de sécurité comprise), une fois
// retirés les RDV déjà affectés et ceux encore en attente d'opérateur.
//
// Le trajet n'est pas connu à ce stade (l'adresse est saisie après) : le
// moteur d'affectation (src/lib/affectation.ts) reste la référence quand
// le RDV est ensuite attribué.
import { EQUIPE } from "@/lib/reseau";
import { db, type Tx } from "@/lib/db";
import { blocagesDuJour, estBloque } from "@/lib/indisponibilites";
import { dateParis, decalerJour, jourSemaineParis } from "@/lib/heure";

// Heures de départ proposées aux clients (celles du site X Detailing).
export const HEURES_CRENEAUX = ["08:30", "11:30", "15:00"];
export const HEURES_CRENEAUX_SAMEDI = ["09:00", "12:00"];
// Un seul rendez-vous le dimanche, et un seul : c'est une ouverture
// exceptionnelle, pas une journée de travail ordinaire.
export const HEURES_CRENEAUX_DIMANCHE = ["10:00"];
const MARGE_MINUTES = 15; // même marge que le moteur d'affectation
// Un créneau libre se réserve jusqu'à la dernière minute. La valeur doit
// rester STRICTEMENT supérieure à DUREE_BLOCAGE_MINUTES (src/lib/paiement.ts,
// 30 min, plancher imposé par Stripe pour l'expiration d'une session
// Checkout) : sinon le paiement de l'acompte peut se finaliser après l'heure
// de départ, et on encaisse pour un créneau déjà commencé.
// En minutes et non en heures : « 45 minutes » ne s'écrit pas « 0,75 heure »
// dans des conditions générales.
export const DELAI_MINIMUM_MINUTES = 45;
export const JOURS_RESERVABLES = 21;

/**
 * Les heures de départ d'un jour donné.
 *
 * Exportée pour le planning professionnel : il affiche la grille entière,
 * les créneaux libres en couleur et les autres grisés sans aucun détail.
 * Sans cette fonction il recopierait les horaires, et les deux listes
 * divergeraient au premier changement.
 */
export function heuresDuJour(jour: string): string[] {
  const jourSemaine = jourSemaineParis(dateParis(jour, "12:00"));
  if (jourSemaine === 0) return HEURES_CRENEAUX_DIMANCHE;
  if (jourSemaine === 6) return HEURES_CRENEAUX_SAMEDI;
  return HEURES_CRENEAUX;
}

function minutes(hhmm: string) {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

// « YYYY-MM-DD » + « HH:mm » en heure de Paris → instant.
export function dateLocale(jour: string, heure = "00:00") {
    return dateParis(jour, heure);
}

function chevauche(debut: number, fin: number, r: { dateHeure: Date; dureeMinutes: number }, marge: number) {
  const d = r.dateHeure.getTime();
  const f = d + (r.dureeMinutes + marge) * 60000;
  return d < fin + marge * 60000 && f > debut;
}

/**
 * Réglages qui changent le calcul sans changer le moteur.
 *
 * Tous sont neutres par défaut : la réservation publique appelle
 * `creneauxDisponibles(jour, duree)` et obtient exactement ce qu'elle
 * obtenait avant l'Espace Pro.
 */
export type OptionsCreneaux = {
  /**
   * Réservation professionnelle : les plages réservées aux pros s'ouvrent,
   * et elles seules les voient.
   */
  pro?: boolean;
  /**
   * Temps de route réservé entre deux rendez-vous, en minutes, en plus de
   * la marge habituelle. L'adresse n'est pas connue à ce stade — elle est
   * saisie après —, donc le tampon vaut pour tous les voisins : c'est le
   * choix prudent, celui qui ne promet pas un créneau intenable.
   */
  tamponMinutes?: number;
  /** Délai minimum avant le créneau, en minutes. */
  delaiMinimumMinutes?: number;
  /** Horizon de réservation, en jours. */
  horizonJours?: number;
  /** Secteur du réseau : seul son licencié compte. Sinon, l'équipe X Detailing. */
  secteurReseauId?: string | null;
};

export async function creneauxDisponibles(
  jour: string,
  dureeMinutes: number,
  tx: Tx = db,
  options: OptionsCreneaux = {}
): Promise<string[]> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(jour)) return [];
  const debutJour = dateParis(jour);
  if (Number.isNaN(debutJour.getTime())) return [];
  const marge = MARGE_MINUTES + Math.max(0, options.tamponMinutes ?? 0);
  const limite = Date.now() + (options.delaiMinimumMinutes ?? DELAI_MINIMUM_MINUTES) * 60000;
  const horizon = Date.now() + (options.horizonJours ?? JOURS_RESERVABLES) * 86400000;
  if (debutJour.getTime() > horizon) return [];

    const jourSemaine = jourSemaineParis(new Date(debutJour.getTime() + 12 * 3600000));
    const heuresDuJour =
      jourSemaine === 0
        ? HEURES_CRENEAUX_DIMANCHE
        : jourSemaine === 6
          ? HEURES_CRENEAUX_SAMEDI
          : HEURES_CRENEAUX;

    // Plages que la direction a réservées aux professionnels : retirées aux
    // particuliers, offertes aux pros. Table vide = rien ne change.
    const reservees = await tx.plageReserveePro.findMany({ where: { jourSemaine }, select: { heure: true } });
    const heuresPro = new Set(reservees.map((p) => p.heure));
    const heures = options.pro ? heuresDuJour : heuresDuJour.filter((h) => !heuresPro.has(h));

  // Requêtes successives : elles peuvent s'exécuter dans une transaction.
  const rdvDuJour = await tx.rendezVous.findMany({
    where: { statut: { not: "ANNULE" }, dateHeure: { gte: debutJour, lt: dateParis(decalerJour(jour, 1)) } },
    select: { dateHeure: true, dureeMinutes: true, operateurId: true, secteurId: true, secteur: { select: { reseau: true } } },
  });
  const ailleurs = options.secteurReseauId ?? null;
  const operateurs = await tx.operateur.findMany({
    where: { statut: "ACTIF", ...(ailleurs ? { licencie: { secteurs: { some: { id: ailleurs } } } } : EQUIPE) }, select: { id: true, heureDebut: true, heureFin: true } });
  if (operateurs.length === 0) return [];
  // Congés et repos : un opérateur bloqué ne compte plus comme libre, et le
  // créneau disparaît du site si personne d'autre ne peut le prendre.
  const blocages = await blocagesDuJour(jour, tx);

    const creneaux: string[] = [];
    for (const heure of heures) {
      const t = minutes(heure);
      const debut = dateParis(jour, heure).getTime();
      const fin = debut + dureeMinutes * 60000;
      if (debut < limite) continue;

      const libres = operateurs.filter(
        (o) =>
          minutes(o.heureDebut) <= t &&
          t + dureeMinutes <= minutes(o.heureFin) &&
          !estBloque(blocages, o.id, heure) &&
          !rdvDuJour.some((r) => r.operateurId === o.id && chevauche(debut, fin, r, marge))
      ).length;
      const enAttente = rdvDuJour.filter((r) => !r.operateurId && (r.secteur?.reseau ? r.secteurId : null) === ailleurs && chevauche(debut, fin, r, marge)).length;
      if (libres - enAttente > 0) creneaux.push(heure);
    }
    return creneaux;
}

