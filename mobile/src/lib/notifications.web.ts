// Navigateur : sert seulement à vérifier les écrans en développement. Rien
// n'est envoyé ; les états se suivent comme sur un téléphone.
import type { EtatNotifications } from "./notifications";
export type { EtatNotifications } from "./notifications";

let etat: EtatNotifications = "a-demander";
let rappel: Date | null = null;
export const taire = (_id: string | null) => {};
export const etatNotifications = async () => etat;
export const inscrireAppareil = async () => {};
export const activerNotifications = async () => (etat = "actives");
export const couperNotifications = async () => (etat = "coupees");
export const quitterNotifications = async () => {};
export const poserPastille = (_n: number) => {};
export const surReception = (_f: () => void) => () => {};
export const surOuverture = (_f: (lien: string) => void) => () => {};
export const lireRappel = async () => rappel;
export const poserRappel = async (date: Date) => {
  rappel = date;
  return true;
};
export const annulerRappel = async () => {
  rappel = null;
};
