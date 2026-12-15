/**
 * Promotions.
 *
 * Une promotion remise le tarif d'une formule, sans jamais toucher la
 * grille PackTarif : le prix plein reste la référence — c'est lui qui
 * s'affiche barré à côté du prix remisé, et c'est lui qui revient quand
 * l'opération se termine.
 *
 * Trois règles tiennent tout le module :
 *
 * 1. Les dates décident, pas un interrupteur qu'on oublie de rebasculer.
 *    Une opération se prépare à l'avance et s'arrête d'elle-même.
 * 2. Jamais de cumul. Deux promotions applicables (une sur la formule, une
 *    sur tout le catalogue) : la plus avantageuse pour le client gagne,
 *    seule. Additionner deux remises est la façon la plus simple de donner
 *    60 % sans l'avoir décidé.
 * 3. Les options ne sont pas remisées. La promotion porte sur la formule
 *    annoncée ; ce que le client ajoute par-dessus reste à son prix.
 *
 * Sans accès à la base, comme src/lib/deplacement.ts : le tunnel de
 * réservation et le back-office importent ces règles et tournent dans le
 * navigateur. Les lectures sont dans src/lib/queries.ts.
 */
import { dateParis } from "@/lib/heure";

/** L'offre de Noël 2026, créée par le catalogue (prisma/catalogue.ts). */
export const ID_OFFRE_NOEL = "promo-noel-2026";

export type TypeRemise = "POURCENT" | "MONTANT";

/**
 * La forme minimale dont le calcul a besoin. Les fonctions de ce module
 * travaillent sur cette structure et non sur la ligne Prisma : elles
 * restent testables sans base, et le tunnel de réservation peut les
 * importer dans le navigateur.
 */
export type ReglePromotion = {
  id: string;
  packId: string | null;
  nom: string;
  mention: string | null;
  type: TypeRemise;
  valeur: number;
  debut: Date | null;
  fin: Date | null;
  actif: boolean;
};

export type EtatPromotion = "EN_COURS" | "PROGRAMMEE" | "EXPIREE" | "INACTIVE";

export const LIBELLE_ETAT_PROMOTION: Record<EtatPromotion, string> = {
  EN_COURS: "En cours",
  PROGRAMMEE: "Programmée",
  EXPIREE: "Terminée",
  INACTIVE: "Désactivée",
};

const arrondi = (v: number) => Math.round(v * 100) / 100;

/**
 * Où en est l'opération.
 *
 * L'ordre compte : une promotion désactivée à la main ne doit pas être
 * annoncée comme « en cours » parce que ses dates, elles, le permettraient.
 */
export function etatPromotion(promo: ReglePromotion, maintenant = new Date()): EtatPromotion {
  if (!promo.actif) return "INACTIVE";
  if (promo.debut && maintenant < promo.debut) return "PROGRAMMEE";
  if (promo.fin && maintenant > promo.fin) return "EXPIREE";
  return "EN_COURS";
}

export function enCours(promo: ReglePromotion, maintenant = new Date()) {
  return etatPromotion(promo, maintenant) === "EN_COURS";
}

/**
 * Le montant déduit du tarif, borné au tarif lui-même : une promotion ne
 * rend pas d'argent, et un pourcentage saisi de travers ne doit pas
 * produire un prix négatif.
 */
export function remiseDe(prix: number, promo: ReglePromotion) {
  if (!(prix > 0) || !(promo.valeur > 0)) return 0;
  const brute = promo.type === "POURCENT" ? (prix * Math.min(promo.valeur, 100)) / 100 : promo.valeur;
  return arrondi(Math.min(Math.max(brute, 0), prix));
}

export function prixRemise(prix: number, promo: ReglePromotion) {
  return arrondi(prix - remiseDe(prix, promo));
}

/** Ce que le client lit sur l'étiquette. Une mention saisie l'emporte. */
export function mentionPromotion(promo: ReglePromotion) {
  if (promo.mention) return promo.mention;
  if (promo.type === "POURCENT") {
    const valeur = Number.isInteger(promo.valeur) ? promo.valeur : arrondi(promo.valeur);
    return `-${valeur.toString().replace(".", ",")} %`;
  }
  return `-${arrondi(promo.valeur).toString().replace(".", ",")} €`;
}

/** Les promotions qui visent cette formule : la sienne, et celles du catalogue entier. */
export function promotionsDuPack(promos: ReglePromotion[], packId: string) {
  return promos.filter((p) => p.packId === null || p.packId === packId);
}

/**
 * La promotion retenue pour ce tarif : celle qui remise le plus. Jamais un
 * cumul (voir l'en-tête du module). À égalité, la promotion propre à la
 * formule passe devant celle du catalogue entier — c'est la plus précise,
 * et c'est son nom que le client a vu sur la formule.
 */
export function meilleurePromotion(
  prix: number,
  promos: ReglePromotion[],
  packId: string,
  maintenant = new Date()
): { promotion: ReglePromotion; remise: number; prix: number } | null {
  const candidates = promotionsDuPack(promos, packId)
    .filter((p) => enCours(p, maintenant))
    .map((p) => ({ promotion: p, remise: remiseDe(prix, p), prix: prixRemise(prix, p) }))
    .filter((c) => c.remise > 0)
    .sort((a, b) => b.remise - a.remise || (a.promotion.packId === null ? 1 : 0) - (b.promotion.packId === null ? 1 : 0));
  return candidates[0] ?? null;
}

/**
 * L'étiquette d'une formule dont les cinq gabarits n'ont pas le même tarif.
 *
 * En principe une seule opération tourne et la question ne se pose pas.
 * Mais « -30 € » et « -20 % » ne gagnent pas sur les mêmes gabarits : on
 * annonce alors celle qui remise le plus de gabarits, et à égalité celle
 * qui remise le plus gros montant. Une étiquette tirée d'un seul gabarit
 * mentirait aux autres.
 */
export function promotionDominante(
  retenues: ({ promotion: ReglePromotion; remise: number } | null)[]
): ReglePromotion | null {
  const compte = new Map<string, { promotion: ReglePromotion; gabarits: number; remise: number }>();
  for (const retenue of retenues) {
    if (!retenue) continue;
    const vu = compte.get(retenue.promotion.id);
    if (vu) {
      vu.gabarits += 1;
      vu.remise += retenue.remise;
    } else {
      compte.set(retenue.promotion.id, { promotion: retenue.promotion, gabarits: 1, remise: retenue.remise });
    }
  }
  return (
    [...compte.values()].sort((a, b) => b.gabarits - a.gabarits || b.remise - a.remise)[0]?.promotion ?? null
  );
}

/**
 * Bornes d'une opération, saisies au jour près : du premier au dernier jour
 * inclus. Une promotion « jusqu'au 24 » doit encore s'appliquer le 24 au
 * soir — borner à minuit la couperait un jour trop tôt.
 */
export function bornesPromotion(debut: unknown, fin: unknown) {
  const jour = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v.trim()) ? v.trim() : null);
  const j1 = jour(debut);
  const j2 = jour(fin);
  return {
    debut: j1 ? dateParis(j1, "00:00") : null,
    fin: j2 ? dateParis(j2, "23:59") : null,
  };
}
