import { createContext } from "react";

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

/** Espace du particulier : teintes relevées sur la vidéo de référence de X Detailing. */
export const cc = {
  ...c,
  fond: "#FEFEFE",
  encre: "#0C0810",
  gris: "#6E6A78",
  grisClair: "#A5A2AE",
  trait: "#E2E0E9",
  carte: "#F2F2F6",
  violet: "#5B21C2",
  violetVif: "#6F31E6",
  violetPale: "#F4EEFE",
  bordPale: "#D3C6F3",
  lavande: "#A78BFA",
  nuit: "#0A0710",
  vert: "#15803D",
  vertVif: "#159A47",
  vertPale: "#DFF2E5",
} as const;
export const policeClient = {
  normal: "Manrope_400Regular",
  moyen: "Manrope_500Medium",
  demi: "Manrope_600SemiBold",
  gras: "Manrope_700Bold",
  tresGras: "Manrope_800ExtraBold",
} as const;

/** Vrai sous les écrans du particulier : même composants, habillage de la vidéo. */
export const HabillageClient = createContext(false);

/** Une couleur par opérateur, toujours la même d'un écran à l'autre. */
const COULEURS_OPERATEUR = [c.violet, c.orange, "#0E7490", "#BE185D", "#4D7C0F", "#1D4ED8"];
export function couleurOperateur(id: string | null | undefined, ordre: string[]) {
  const rang = id ? ordre.indexOf(id) : -1;
  return rang < 0 ? c.grisClair : COULEURS_OPERATEUR[rang % COULEURS_OPERATEUR.length];
}
