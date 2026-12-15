/**
 * Contenus des pages publiques qui ne viennent ni de la grille du
 * back-office ni du barème de déplacement.
 *
 * Tout ce qui est écrit ici a été fourni par la direction avec la maquette
 * de décembre 2026. Rien n'est estimé : une valeur absente reste absente.
 */

/**
 * Communes desservies, dans l'ordre d'affichage.
 *
 * Pompignac n'y figure pas : c'est le siège, et son nom n'apparaît que
 * dans les mentions légales — la fiche Google de l'entreprise, mobile, ne
 * porte aucune adresse.
 */
export const VILLES = [
  "Bordeaux",
  "Mérignac",
  "Pessac",
  "Talence",
  "Bègles",
  "Bruges",
  "Le Bouscat",
  "Cenon",
  "Floirac",
  "Lormont",
  "Bassens",
  "Ambarès-et-Lagrave",
  "Villenave-d’Ornon",
  "Gradignan",
  "Artigues-près-Bordeaux",
  "Carignan-de-Bordeaux",
  "Tresses",
  "Latresne",
  "Créon",
  "Saint-Loubès",
  "Libourne",
] as const;

/**
 * Note et avis de la fiche Google, relevés à la main en décembre 2026.
 *
 * Ils ne se mettent pas à jour seuls : un nouvel avis sur la fiche
 * n'apparaît ici que si on l'y ajoute. Le branchement sur l'API Google
 * Places reste à faire.
 */
export const NOTE_GOOGLE = { note: "5,0", nombre: 11 } as const;

export type Avis = { auteur: string; date: string; lieu?: string; texte: string };

export const AVIS: Avis[][] = [
  [
    {
      auteur: "Elodie Massot",
      date: "déc. 2026",
      texte:
        "Entreprise super sérieuse, à recommander +++ Voiture donnée ultra sale et je n’attendais pas un si beau résultat ! Sérieux, méticuleux et très sympa. Tout ça pour des tarifs plus que corrects. Allez-y les yeux fermés.",
    },
    {
      auteur: "Habitat Faucheux",
      date: "déc. 2026",
      lieu: "Mérignac",
      texte:
        "Mathieu est très professionnel, ponctuel et à l’écoute. Travail soigné, minutieux et de qualité. Le résultat est au rendez-vous, mon véhicule a retrouvé une seconde jeunesse !",
    },
    {
      auteur: "Celly Denaves",
      date: "déc. 2026",
      lieu: "Bordeaux",
      texte:
        "Mathieu s’est bien déplacé en centre-ville de Bordeaux et j’en suis très satisfaite, travail sérieux. Très bonne prestation.",
    },
    {
      auteur: "Adrien Le Saulnier",
      date: "nov. 2026",
      texte:
        "Je l’ai retrouvé comme neuf ! Les plastiques ont même été refaits à neuf ! Je ne peux que recommander pour leur efficacité et leur rapidité !",
    },
    {
      auteur: "M Cuy",
      date: "déc. 2026",
      texte: "Extraordinaire, je ne reconnais pas ma voiture, elle est neuve. Super génial.",
    },
  ],
  [
    {
      auteur: "Paul Caumeil",
      date: "nov. 2026",
      texte:
        "Un résultat impeccable, une grande attention aux détails et un service au top. Ma voiture est ressortie comme neuve ! Je recommande vivement pour son sérieux et son professionnalisme.",
    },
    {
      auteur: "Amand Bertolini",
      date: "nov. 2026",
      texte:
        "Superbe expérience avec l’entreprise, je recommande vivement ! Je serai de nouveau client, merci encore pour le superbe travail effectué !",
    },
    {
      auteur: "Ines Boukhemma",
      date: "nov. 2026",
      texte:
        "J’ai fait nettoyer ma voiture par X Detailing et j’en suis très contente ! Un professionnel au top, très minutieux.",
    },
    {
      auteur: "Mariette Betetene Amayene",
      date: "déc. 2026",
      texte: "Intérieur remis à neuf par Mathieu. Merci.",
    },
    {
      auteur: "Philippe de Gordon",
      date: "nov. 2026",
      texte: "Très professionnel, je recommande.",
    },
  ],
];

/** Téléphone tel qu'on le lit à voix haute : « 06 49 36 83 28 ». */
export function telephoneLisible(international: string) {
  const chiffres = international.replace(/\D/g, "").replace(/^33/, "0");
  return chiffres.replace(/(\d{2})(?=\d)/g, "$1 ");
}

/** « 109 € » pour un montant rond, « 98,10 € » sinon. */
export function prixCourt(montant: number) {
  return Number.isInteger(montant) ? `${montant} €` : `${montant.toFixed(2).replace(".", ",")} €`;
}
