import { DISTANCE_MAX_TARIFEE, TRANCHES_DEPLACEMENT } from "@/lib/deplacement";
import { dureeLisible, formatParis } from "@/lib/heure";
import type { PrestationPublique } from "@/lib/prestationsPubliques";
import { DELAI_ANNULATION_HEURES, TAUX_ACOMPTE } from "@/lib/rendezVous";
import { prixCourt } from "@/lib/vitrine";
import type { QuestionReponse } from "./Faq";

/*
 * Questions-réponses des pages publiques.
 *
 * Les formulations sont celles de la maquette ; les chiffres, eux, sont
 * relus à chaque rendu dans la grille, le barème de déplacement et les
 * règles de réservation. Une réponse qui annonce 109 € quand la grille dit
 * 119 € est une promesse fausse, et c'est elle que citent les moteurs.
 */

export type Offre = { mention: string; fin: string } | null;

const ACOMPTE = `${Math.round(TAUX_ACOMPTE * 100)} %`;
const GRATUIT_JUSQUA = TRANCHES_DEPLACEMENT[0].jusquaKm;

/** « 2h », « 3h30 » → « 2 h », « 3 h 30 », la forme d'une phrase. */
function duree(minutes: number) {
  return dureeLisible(minutes).replace(/h(\d+)?/, (_m, reste) => (reste ? ` h ${reste}` : " h"));
}

function fourchette(p: PrestationPublique) {
  const prix = p.tarifs.map((t) => t.prixPlein);
  const bas = Math.min(...prix);
  const haut = Math.max(...prix);
  return bas === haut ? prixCourt(bas) : `Entre ${prixCourt(bas)} et ${prixCourt(haut)}`;
}

const depart = (p: PrestationPublique) => prixCourt(Math.min(...p.tarifs.map((t) => t.prixPlein)));

function phraseDeplacement() {
  const [, ...payantes] = TRANCHES_DEPLACEMENT;
  const suite = payantes
    .map((t, i) => `+${t.prix} € de ${TRANCHES_DEPLACEMENT[i].jusquaKm} à ${t.jusquaKm} km`)
    .join(" et ");
  return `Il est offert jusqu’à ${GRATUIT_JUSQUA} km.${suite ? ` Au-delà, comptez ${suite}.` : ""}`;
}

function phraseOffre(offre: Offre) {
  if (!offre) return "";
  const jour = formatParis(new Date(offre.fin), { day: "numeric", month: "long" });
  return ` Jusqu’au ${jour}, toutes les formules sont à ${offre.mention}.`;
}

function phraseDurees(prestations: PrestationPublique[]) {
  const bas = Math.min(...prestations.map((p) => p.dureeMinMinutes));
  const haut = Math.max(...prestations.map((p) => p.dureeMaxMinutes));
  return `Entre ${duree(bas)} et ${duree(haut)} selon la formule choisie et la taille du véhicule.`;
}

const parId = (prestations: PrestationPublique[], id: string) => prestations.find((p) => p.packId === id);

// Les deux formules de la grille : Concession traite l'intérieur seul,
// Concession Luxe y ajoute l'extérieur.
export const formuleInterieur = (prestations: PrestationPublique[]) => parId(prestations, "pack-concession");
export const formuleComplete = (prestations: PrestationPublique[]) => parId(prestations, "pack-concession-luxe");

export function questionsAccueil(prestations: PrestationPublique[], offre: Offre): QuestionReponse[] {
  const interieur = formuleInterieur(prestations);
  const complet = formuleComplete(prestations);
  // Les deux formules de la grille si elles existent ; sinon chaque formule de
  // la grille, sans rien supposer de son contenu.
  const prix =
    interieur && complet
      ? `Le nettoyage intérieur commence à ${depart(interieur)} et le lavage intérieur + extérieur à ${depart(complet)}, selon le gabarit du véhicule.`
      : `${prestations.map((p) => `${p.titre} à partir de ${depart(p)}`).join(", ")}, selon le gabarit du véhicule.`;

  return [
    {
      q: "Combien coûte un lavage auto à domicile à Bordeaux ?",
      r: `${prix} Le déplacement est offert jusqu’à ${GRATUIT_JUSQUA} km.${phraseOffre(offre)}`,
    },
    {
      q: "Dans quelles villes intervenez-vous ?",
      r: `À Bordeaux et dans un rayon de ${DISTANCE_MAX_TARIFEE} km : Mérignac, Pessac, Talence, Bègles, Bruges, Le Bouscat, Cenon, Floirac, Lormont, Gradignan, Villenave-d’Ornon, Artigues-près-Bordeaux, Créon, Saint-Loubès, Libourne et les communes voisines.`,
    },
    {
      q: "Combien de temps dure un nettoyage de voiture à domicile ?",
      r: phraseDurees(prestations),
    },
    {
      q: "Pouvez-vous laver ma voiture sur mon lieu de travail ?",
      r: "Oui. Nous intervenons à domicile comme au bureau : votre voiture est nettoyée pendant que vous travaillez.",
    },
    {
      q: "Comment se passent le paiement et l’annulation ?",
      r: `Un acompte de ${ACOMPTE} est bloqué sur votre carte à la réservation, et débité seulement quand un laveur accepte. Le solde se règle sur place une fois la prestation terminée. L’annulation est gratuite jusqu’à ${DELAI_ANNULATION_HEURES} h avant le rendez-vous.`,
    },
    {
      q: "Quelle différence entre un lavage auto et du detailing ?",
      r: "Un lavage classique nettoie les surfaces visibles. Le detailing va plus loin : chaque élément est traité à la main, des coutures des sièges aux aérations, pour un rendu proche du neuf.",
    },
  ];
}

export function questionsTarifs(prestations: PrestationPublique[]): QuestionReponse[] {
  const interieur = formuleInterieur(prestations);
  const complet = formuleComplete(prestations);
  const liste: QuestionReponse[] = [];
  if (interieur) {
    liste.push({
      q: "Combien coûte un nettoyage intérieur de voiture à domicile ?",
      r: `${fourchette(interieur)} selon le gabarit, pour ${interieur.duree} de travail : aspiration, shampoing des sièges et moquettes, plastiques, seuils de porte et vitres intérieures.`,
    });
  }
  if (complet) {
    liste.push({
      q: "Quel est le prix d’un lavage complet intérieur + extérieur ?",
      r: `${fourchette(complet)} selon le gabarit. La formule comprend l’intérieur complet, le pré-lavage, le lavage manuel de la carrosserie, les passages de roues et les pneus.`,
    });
  }
  liste.push(
    { q: "Le déplacement est-il compris dans le prix ?", r: phraseDeplacement() },
    {
      q: "Quels moyens de paiement acceptez-vous ?",
      // Les moyens de paiement sont ceux de l'article 6 des conditions
      // générales : acompte par carte en ligne, solde par carte ou en espèces.
      r: `Un acompte de ${ACOMPTE} est bloqué en ligne sur votre carte bancaire, et débité quand un laveur accepte ; le solde sur place, par carte ou en espèces.`,
    }
  );
  return liste;
}

export { ACOMPTE, GRATUIT_JUSQUA, depart, duree, fourchette, phraseDeplacement };
