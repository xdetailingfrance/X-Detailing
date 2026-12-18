// Couleurs et mesures relevées sur les maquettes de X Detailing.
export const c = {
  fond: "#ECF0F5",
  carte: "#FFFFFF",
  encre: "#0F172A",
  gris: "#64748B",
  grisClair: "#94A3B8",
  trait: "#E2E8F0",
  violet: "#6D28D9",
  violetVif: "#7C3AED",
  violetPale: "#F0EAFD",
  lavande: "#C4B5FD",
  nuit: "#09050F",
  vert: "#15803D",
  vertPale: "#E3F4E8",
  jaune: "#A16207",
  jaunePale: "#FDF0C4",
  rouge: "#B91C1C",
  rougePale: "#FDE8E8",
  orange: "#E8772E",
  orangePale: "#FDEBDD",
  bleuGris: "#E9EEF4",
} as const;

export const police = {
  normal: "Inter_400Regular",
  moyen: "Inter_500Medium",
  demi: "Inter_600SemiBold",
  gras: "Inter_700Bold",
  tresGras: "Inter_800ExtraBold",
} as const;

/** Une couleur par opérateur, toujours la même d'un écran à l'autre. */
const COULEURS_OPERATEUR = [c.violet, c.orange, "#0E7490", "#BE185D", "#4D7C0F", "#1D4ED8"];
export function couleurOperateur(id: string | null | undefined, ordre: string[]) {
  const rang = id ? ordre.indexOf(id) : -1;
  return rang < 0 ? c.grisClair : COULEURS_OPERATEUR[rang % COULEURS_OPERATEUR.length];
}
