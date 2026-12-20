import type { Categorie } from "./types";

/** Le tarif d'une formule ; `prixPromo` est ce que le client paie quand une promotion court. */
export type Tarif = { categorie: Categorie; prix: number; prixPromo?: number | null; promotion?: string | null };
export type Option = { id: string; nom: string; prix: number; unite: string | null; quantiteMax: number | null };
export type Formules = { formules: { id: string; nom: string; dureeMinutes: number; tarifs: Tarif[] }[]; options: Option[] };

export const arrondi = (v: number) => Math.round(v * 100) / 100;

/** Les formules tarifées pour ce véhicule : les autres seraient refusées. */
export const formulesPour = (catalogue: Formules, categorie: Categorie | null | undefined) =>
  catalogue.formules.flatMap((p) => {
    const tarif = p.tarifs.find((t) => t.categorie === categorie);
    return tarif ? [{ ...p, nom: p.nom.trim(), tarif }] : [];
  });

/** « 12,5 » comme « 12.5 » ; vide ou illisible : null. */
export function nombre(texte: string): number | null {
  const t = texte.trim().replace(/\s/g, "").replace(",", ".");
  return t !== "" && Number.isFinite(Number(t)) ? Number(t) : null;
}
export const enTexte = (n: number) => String(n).replace(".", ",");

/** Même calcul que src/lib/devisSociete.ts côté serveur, qui fait foi. */
export type LigneDevis = { libelle: string; passages: number; prixHt: number; rythme: "MOIS" | "UNE_FOIS" };
export function totauxDevis(lignes: LigneDevis[], mois: number | null) {
  const fois = (l: LigneDevis) => (l.rythme === "MOIS" ? (mois ?? 1) : 1);
  const ht = arrondi(lignes.reduce((s, l) => s + l.prixHt * fois(l), 0));
  const tva = arrondi(ht * 0.2);
  return {
    ht, tva, ttc: arrondi(ht + tva),
    mensuelHt: arrondi(lignes.reduce((s, l) => s + (l.rythme === "MOIS" ? l.prixHt : 0), 0)),
    passages: lignes.reduce((s, l) => s + l.passages * fois(l), 0),
  };
}
export const libelleDuree = (mois: number | null) => (!mois ? "Ponctuel" : mois % 12 ? `${mois} mois` : mois === 12 ? "1 an" : `${mois / 12} ans`);
