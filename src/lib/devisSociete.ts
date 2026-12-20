/**
 * Devis de société : des passages chiffrés librement, sur une durée.
 *
 * Chaque ligne porte son propre prix hors taxes, pour les passages qu'elle
 * annonce : « 3 passages, 200 € HT » vaut 200, pas 600. Une ligne mensuelle
 * est multipliée par la durée, une ligne ponctuelle ne compte qu'une fois.
 *
 * Sans accès à la base : le formulaire du site importe le même calcul que le
 * serveur, qui reste seul à décider du total enregistré.
 */
import { ENTREPRISE } from "@/lib/entreprise";

export type LigneDevis = { libelle: string; passages: number; prixHt: number; rythme: "MOIS" | "UNE_FOIS" };

export const TAUX_TVA_DEVIS = ENTREPRISE.regimeTva?.type === "ASSUJETTI" ? ENTREPRISE.regimeTva.taux : 0;
export const DUREE_MAX_MOIS = 60;
const LIGNES_MAX = 20;
const arrondi = (v: number) => Math.round(v * 100) / 100;

export function totauxDevis(lignes: LigneDevis[], dureeMois: number | null) {
  const fois = (l: LigneDevis) => (l.rythme === "MOIS" ? (dureeMois ?? 1) : 1);
  const ht = arrondi(lignes.reduce((s, l) => s + l.prixHt * fois(l), 0));
  const tva = arrondi(ht * TAUX_TVA_DEVIS);
  return {
    ht,
    tva,
    ttc: arrondi(ht + tva),
    mensuelHt: arrondi(lignes.reduce((s, l) => s + (l.rythme === "MOIS" ? l.prixHt : 0), 0)),
    passages: lignes.reduce((s, l) => s + l.passages * fois(l), 0),
  };
}

/** « 6 mois », « 1 an », « 2 ans », ou « Ponctuel ». */
export function libelleDuree(dureeMois: number | null) {
  if (!dureeMois) return "Ponctuel";
  if (dureeMois % 12 === 0) return dureeMois === 12 ? "1 an" : `${dureeMois / 12} ans`;
  return `${dureeMois} mois`;
}

/** « 3 passages par mois » */
export const libellePassages = (l: LigneDevis) =>
  `${l.passages} passage${l.passages > 1 ? "s" : ""}${l.rythme === "MOIS" ? " par mois" : ""}`;

/** Lignes reçues d'un formulaire, vérifiées une par une. */
export function lireLignes(
  brutes: unknown,
  dureeMois: unknown
): { ok: true; lignes: LigneDevis[]; dureeMois: number | null } | { ok: false; error: string } {
  if (!Array.isArray(brutes) || !brutes.length) return { ok: false, error: "Ajoutez au moins une ligne au devis." };
  if (brutes.length > LIGNES_MAX) return { ok: false, error: `${LIGNES_MAX} lignes au plus.` };
  const duree = dureeMois == null || dureeMois === "" ? null : Number(dureeMois);
  if (duree != null && (!Number.isInteger(duree) || duree < 1 || duree > DUREE_MAX_MOIS)) {
    return { ok: false, error: `La durée va de 1 à ${DUREE_MAX_MOIS} mois.` };
  }
  const lignes: LigneDevis[] = [];
  for (const [i, b] of brutes.entries()) {
    const libelle = typeof b?.libelle === "string" ? b.libelle.trim().slice(0, 120) : "";
    const passages = Number(b?.passages);
    const prixHt = b?.prixHt == null || b.prixHt === "" ? NaN : Number(b.prixHt);
    if (!libelle) return { ok: false, error: `Ligne ${i + 1} : indiquez la prestation.` };
    if (!Number.isInteger(passages) || passages < 1 || passages > 1000) return { ok: false, error: `Ligne ${i + 1} : nombre de passages invalide.` };
    if (!Number.isFinite(prixHt) || prixHt < 0 || prixHt > 100000) return { ok: false, error: `Ligne ${i + 1} : prix invalide.` };
    lignes.push({ libelle, passages, prixHt: arrondi(prixHt), rythme: duree != null && b.rythme !== "UNE_FOIS" ? "MOIS" : "UNE_FOIS" });
  }
  return { ok: true, lignes, dureeMois: duree };
}
