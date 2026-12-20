/**
 * Un seul système pour toute l'application : noir, blanc, gris, à plat.
 * Le violet de X Detailing marque l'action principale d'un écran (une seule),
 * la progression, les interrupteurs allumés et les promotions. Chez le client,
 * un choix sélectionné reste noir. Côté direction et opérateur, choix, icônes
 * et cartes fortes sont violets aussi : voir `ui/teinte.tsx`.
 */
export const c = {
  fond: "#FFFFFF",
  surface: "#F3F3F3",
  surfaceForte: "#E8E8E8",
  trait: "#E8E8E8",
  encre: "#000000",
  gris: "#5E5E5E",
  grisClair: "#6B6B6B",
  inactif: "#A6A6A6",
  /** Sur fond noir : texte second et filet. */
  nuit: "#000000",
  grisNuit: "#AFAFAF",
  traitNuit: "#333333",
  accent: "#6D28D9",
  accentPresse: "#5B21B6",
  accentPale: "#F1EBFC",
  accentPalePresse: "#E4D9F9",
  accentClair: "#B79CFA",
  /** Sur fond violet : texte second et filet. */
  surAccent: "#E4D9F9",
  traitAccent: "#8B57E0",
  vert: "#0E8345",
  vertPale: "#EAF6ED",
  jaune: "#7A5200",
  jaunePale: "#FDF2DC",
  rouge: "#C5112F",
  rougePale: "#FFF0EE",
  orange: "#E8772E",
  orangePale: "#FFF0E6",
} as const;

/**
 * Aucune police chargée : l'iPhone affiche alors SF Pro, la sienne, et choisit
 * lui-même la coupe Display à partir de 20 points. Ne pas embarquer le fichier
 * d'Apple : sa licence le réserve à ses appareils. Android prend Roboto.
 */
export const graisse = { normal: "400", moyen: "500", demi: "600", gras: "700" } as const;

/** Rayons : surfaces, photos et grandes cartes, feuilles qui montent du bas, et tout ce qui est en pilule. */
export const rayon = { surface: 12, photo: 16, feuille: 24, pilule: 999 } as const;

/** Une couleur par opérateur, toujours la même d'un écran à l'autre. */
const COULEURS_OPERATEUR = [c.accent, "#C2410C", "#0E7490", "#BE185D", "#4D7C0F", "#1D4ED8"];
export function couleurOperateur(id: string | null | undefined, ordre: string[]) {
  const rang = id ? ordre.indexOf(id) : -1;
  return rang < 0 ? c.grisClair : COULEURS_OPERATEUR[rang % COULEURS_OPERATEUR.length];
}
