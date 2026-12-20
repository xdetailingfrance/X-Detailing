import { euros } from "@/lib/format";
import type { Catalogue, Prestation } from "@/lib/types";

/** « 109 € », mais « 98,10 € ». */
export const prix = (n: number) => euros(n, Number.isInteger(n) ? 0 : 2);

const moinsCher = (p: Prestation) => [...p.tarifs].sort((a, b) => a.prix - b.prix)[0]!;
export const desPrix = (p: Prestation) => ({ ...moinsCher(p), plusieurs: p.tarifs.length > 1 });

/** La promotion en cours, lue dans les prix : rien n'est annoncé que la grille n'applique pas. */
export function promotionEnCours(catalogue: Catalogue) {
  const remisees = catalogue.prestations.filter((p) => p.promotion && p.tarifs.some((t) => t.prix < t.prixPlein));
  if (remisees.length === 0) return null;
  const taux = new Set(remisees.flatMap((p) => p.tarifs.map((t) => Math.round((1 - t.prix / t.prixPlein) * 1000) / 10)));
  const unique = taux.size === 1 ? [...taux][0]! : null;
  return {
    nom: remisees[0]!.promotion!.nom,
    valeur: unique ? `−${String(unique).replace(".", ",")} %` : remisees[0]!.promotion!.mention,
    partout: remisees.length === catalogue.prestations.length,
  };
}

/** Au-dessus du titre : ce que couvre la formule. */
export function surtitre(p: Prestation) {
  const interieur = /int[ée]rieur/i.test(p.titre);
  const exterieur = /ext[ée]rieur/i.test(p.titre);
  if (interieur && exterieur) return "Intérieur + extérieur";
  return interieur ? "Intérieur" : exterieur ? "Extérieur" : p.surtitre;
}

const MARQUES_DOUBLES = /^(alfa romeo|land rover|aston martin|rolls royce|great wall|lynk & co|ds automobiles)\b/i;
/** Un seul champ à l'écran, deux dans la fiche du véhicule. */
export function marqueEtModele(saisie: string) {
  const texte = saisie.trim().replace(/\s+/g, " ");
  const marque = MARQUES_DOUBLES.exec(texte)?.[0] ?? texte.split(" ")[0] ?? "";
  return { marque: marque.slice(0, 40), modele: texte.slice(marque.length).trim().slice(0, 40) };
}
