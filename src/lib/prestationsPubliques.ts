// Prestations proposées à la réservation en ligne (page d'accueil). Les
// prix et les options viennent TOUJOURS de la grille du back-office
// (Packs & Tarifs) : ce fichier ne fait que les présenter.
import { lignesDescription, type IconePoint, type LigneFormule } from "@/lib/descriptionFormule";
import { db } from "@/lib/db";
import { listerOptionsActives, listerPacksAvecTarifs, promotionsEnCours } from "@/lib/queries";
import { plageDureeLisible } from "@/lib/heure";
import { ID_OFFRE_NOEL, meilleurePromotion, mentionPromotion, promotionDominante } from "@/lib/promotions";

export type PrestationPublique = {
  packId: string;
  titre: string;
  /** Ligne courte au-dessus du titre : ce que la formule est, en mots de recherche. */
  surtitre: string | null;
  accroche: string;
  /** Ce que la formule comprend, en quelques lignes. Vide : rien n'est listé. */
  /** Ce que comprend la formule, ligne par ligne. */
  lignes: LigneFormule[];
  /** La formule mise en avant dans la grille. */
  vedette: boolean;
  description: string | null;
  duree: string;
  /** Bornes de la durée, en minutes, pour les textes qui les comparent. */
  dureeMinMinutes: number;
  dureeMaxMinutes: number;
  /**
   * `prix` est ce que le client paiera, promotion comprise ; `prixPlein`
   * est le tarif de la grille, qui s'affiche barré quand les deux
   * diffèrent. Ils viennent du même calcul que la réservation
   * (src/lib/rendezVous.ts) : le prix annoncé est le prix facturé.
   */
  tarifs: { categorie: string; prix: number; prixPlein: number }[];
  /** `noel` : la remise est celle des fêtes, son badge porte le bonnet. */
  promotion: { nom: string; mention: string; noel: boolean } | null;
};

export type OptionPublique = {
  id: string;
  nom: string;
  prix: number;
  groupe: string | null;
  unite: string | null;
  quantiteMax: number;
};

/*
 * Présentation commerciale des formules : ce que la grille du back-office
 * ne porte pas. L'ordre de ce tableau est l'ordre d'affichage.
 *
 * Les points des deux formules Concession reprennent leur description en
 * base, rien de plus, à raison d'un geste par ligne : Concession couvre
 * l'intérieur seul, Concession Luxe y ajoute l'extérieur.
 */
const PRESENTATION: Record<
  string,
  { titre: string; surtitre: string; accroche: string; points: { icone: IconePoint; texte: string }[]; vedette?: boolean }
> = {
  "pack-concession": {
    titre: "Concession",
    surtitre: "Préparation esthétique",
    accroche: "Le rendu showroom, prêt pour la revente ou la livraison.",
    points: [
      { icone: "aspiration", texte: "Aspiration habitacle et coffre" },
      { icone: "ouvrant", texte: "Seuils de porte" },
      { icone: "shampoing", texte: "Shampoing sièges, tapis et moquettes" },
      { icone: "siege", texte: "Cuir et alcantara" },
      { icone: "vitre", texte: "Vitrerie intérieure" },
      { icone: "eclat", texte: "Finition plastiques et parfum" },
    ],
  },
  "pack-concession-luxe": {
    titre: "Concession Luxe",
    surtitre: "Detailing haut de gamme",
    accroche: "La formule la plus poussée, pour les véhicules d’exception.",
    points: [
      { icone: "plus", texte: "Tout le niveau Concession" },
      { icone: "mousse", texte: "Pré-lavage mousse active" },
      { icone: "eponge", texte: "Lavage manuel extérieur" },
      { icone: "roue", texte: "Passages de roues et pneus" },
      { icone: "ouvrant", texte: "Ouvrants" },
      { icone: "sechage", texte: "Séchage premium" },
      { icone: "etoile", texte: "Finition showroom" },
      { icone: "controle", texte: "Contrôle qualité" },
    ],
  },
};
const ORDRE_FORMULES = Object.keys(PRESENTATION);
const ORDRE_CATEGORIES = ["CITADINE", "BERLINE", "SUV", "MONOSPACE", "UTILITAIRE"];

export function titrePrestation(packId: string, nomPack: string) {
  return PRESENTATION[packId]?.titre ?? nomPack;
}

/** Formule du catalogue : ses points rédigés. Créée au back-office : sa description, découpée en lignes. */
export function lignesPrestation(packId: string, description: string | null): LigneFormule[] {
  const presentation = PRESENTATION[packId];
  return presentation ? presentation.points.map((point) => ({ type: "point" as const, ...point })) : lignesDescription(description);
}

export async function prestationsPubliques(): Promise<PrestationPublique[]> {
  const [packs, promos] = await Promise.all([listerPacksAvecTarifs(), promotionsEnCours()]);
  // Les formules connues d'abord, dans l'ordre de la présentation ; une
  // formule créée au back-office sans présentation vient ensuite.
  const offreNoelEnCours = promos.some((p) => p.id === ID_OFFRE_NOEL);
  const rang = (id: string) => {
    const i = ORDRE_FORMULES.indexOf(id);
    return i === -1 ? ORDRE_FORMULES.length : i;
  };
  return packs
    .filter((p) => p.tarifs.length > 0)
    .sort((a, b) => rang(a.id) - rang(b.id))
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
        surtitre: presentation?.surtitre ?? null,
        // Sans présentation, la description est déjà rendue ligne à ligne.
        accroche: presentation?.accroche ?? "",
        lignes: lignesPrestation(p.id, p.description),
        vedette: presentation?.vedette ?? false,
        description: p.description,
        duree: plageDureeLisible(p.dureeMinMinutes, p.dureeMaxMinutes),
        dureeMinMinutes: p.dureeMinMinutes,
        dureeMaxMinutes: p.dureeMaxMinutes,
        tarifs: tarifs.map((t, i) => ({
          categorie: t.categorie,
          prix: retenues[i]?.prix ?? t.prix,
          prixPlein: t.prix,
        })),
        promotion: dominante
          ? {
              nom: dominante.nom,
              mention: mentionPromotion(dominante),
              noel: offreNoelEnCours || /no[ëe]l/i.test(`${dominante.nom} ${mentionPromotion(dominante)}`),
            }
          : null,
      };
    });
}

/**
 * L'offre de Noël, si elle court en ce moment. Les pages publiques s'en
 * servent pour le bandeau et le compte à rebours ; la remise elle-même
 * est déjà dans les prix de `prestationsPubliques`.
 */
export async function offreDeNoel(): Promise<{ mention: string; fin: string } | null> {
  const promo = (await promotionsEnCours()).find((p) => p.id === ID_OFFRE_NOEL);
  if (!promo || !promo.fin) return null;
  const mention = promo.type === "POURCENT" ? `−${promo.valeur} %` : `−${promo.valeur} €`;
  return { mention, fin: promo.fin.toISOString() };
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


const RESERVATIONS_MINIMUM = 5;
/** La formule la plus réservée par les particuliers ; null tant que l'écart ne dit rien. */
export async function packLePlusChoisi(): Promise<string | null> {
  const rangs = await db.rendezVous.groupBy({
    by: ["packId"],
    where: { statut: { not: "ANNULE" }, entrepriseId: null, pack: { actif: true } },
    _count: { _all: true },
    orderBy: { _count: { packId: "desc" } },
    take: 2,
  });
  const [premier, second] = rangs;
  return premier && premier._count._all >= RESERVATIONS_MINIMUM && premier._count._all > (second?._count._all ?? 0) ? premier.packId : null;
}
