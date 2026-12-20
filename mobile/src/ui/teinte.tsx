import { createContext, useContext, type ReactNode } from "react";
import { c } from "@/lib/theme";

/**
 * Couleur des choix, des icônes et des onglets. Noire chez le client ; violette
 * dans les espaces direction et opérateur, posée par leur `_layout`.
 */
const Teinte = createContext<string>(c.encre);
export const useTeinte = () => useContext(Teinte);
export const Violet = ({ children }: { children: ReactNode }) => <Teinte value={c.accent}>{children}</Teinte>;
