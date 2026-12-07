// Prestations proposées à la réservation en ligne (page d'accueil). Les
// prix et les options viennent TOUJOURS de la grille du back-office
// (Packs & Tarifs) : ce fichier ne fait que les présenter.
import { listerOptionsActives, listerPacksAvecTarifs, promotionsEnCours } from "@/lib/queries";
import { plageDureeLisible } from "@/lib/heure";
import { meilleurePromotion, mentionPromotion, promotionDominante } from "@/lib/promotions";

export type PrestationPublique = {
  packId: string;
  titre: string;
  accroche: string;
  description: string | null;
  duree: string;
  /**
   * `prix` est ce que le client paiera, promotion comprise ; `prixPlein`
   * est le tarif de la grille, qui s'affiche barré quand les deux
   * diffèrent. Ils viennent du même calcul que la réservation
   * (src/lib/rendezVous.ts) : le prix annoncé est le prix facturé.
   */
  tarifs: { categorie: string; prix: number; prixPlein: number }[];
  promotion: { nom: string; mention: string } | null;
};

export type OptionPublique = {
  id: string;
  nom: string;
  prix: number;
  groupe: string | null;
  unite: string | null;
  quantiteMax: number;
};

const PRESENTATION: Record<string, { titre: string; accroche: string }> = {
  "pack-concession": {
    titre: "Lavage intérieur",
    accroche: "Sièges, moquettes, surfaces : l'habitacle comme au premier jour.",
  },
  "pack-concession-luxe": {
    titre: "Lavage intérieur + extérieur",
    accroche: "L'habitacle et la carrosserie, lavés à la main jusqu'à la finition.",
  },
};
const ORDRE_CATEGORIES = ["CITADINE", "BERLINE", "SUV", "MONOSPACE", "UTILITAIRE"];

export function titrePrestation(packId: string, nomPack: string) {
  return PRESENTATION[packId]?.titre ?? nomPack;
}

export async function prestationsPubliques(): Promise<PrestationPublique[]> {
  const [packs, promos] = await Promise.all([listerPacksAvecTarifs(), promotionsEnCours()]);
  return packs
    .filter((p) => p.tarifs.length > 0)
    .map((p) => {
      const presentation = PRESENTATION[p.id];
      const tarifs = [...p.tarifs].sort(
        (a, b) => ORDRE_CATEGORIES.indexOf(a.categorie) - ORDRE_CATEGORIES.indexOf(b.categorie)
      );
      const retenues = tarifs.map((t) => meilleurePromotion(t.prix, promos, p.id));
      const dominante = promotionDominante(retenues);
      return {
        packId: p.id,
        titre: titrePrestation(p.id, p.nom),
        accroche: presentation?.accroche ?? p.description ?? "",
        description: p.description,
        duree: plageDureeLisible(p.dureeMinMinutes, p.dureeMaxMinutes),
        tarifs: tarifs.map((t, i) => ({
          categorie: t.categorie,
          prix: retenues[i]?.prix ?? t.prix,
          prixPlein: t.prix,
        })),
        promotion: dominante ? { nom: dominante.nom, mention: mentionPromotion(dominante) } : null,
      };
    });
}

export async function optionsPubliques(): Promise<OptionPublique[]> {
  return (await listerOptionsActives()).map((o) => ({
      id: o.id,
      nom: o.nom,
      prix: o.prix,
      groupe: o.groupe ?? null,
      unite: o.unite ?? null,
      quantiteMax: o.quantiteMax ?? 1,
    }));
}

