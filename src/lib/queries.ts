// Lectures avec relations, partagées par les pages et les routes.
import type { Prisma } from "@/generated/prisma/client";
import { db, sansDecimal, versDevis, versRdv, type Tx } from "@/lib/db";
import { meilleurePromotion, type ReglePromotion, type TypeRemise } from "@/lib/promotions";

// _count plutôt que la liste des RDV : la page clients n'a besoin que du
// nombre, et charger les rendez-vous de cinquante fiches pour l'afficher
// serait payer cher une information de comptage.
const INCLUDE_CLIENT = {
  adresses: { orderBy: { createdAt: "asc" } },
  vehicules: { orderBy: { createdAt: "asc" } },
  _count: { select: { rendezVous: true } },
} satisfies Prisma.ClientInclude;

export async function clientAvecRelations(id: string) {
  return db.client.findUnique({ where: { id }, include: INCLUDE_CLIENT });
}

export async function listerClientsAvecRelations() {
  return db.client.findMany({ include: INCLUDE_CLIENT, orderBy: { createdAt: "desc" } });
}

export type ClientComplet = NonNullable<Awaited<ReturnType<typeof clientAvecRelations>>>;

export async function packAvecTarifs(packId: string) {
  const pack = await db.pack.findUnique({ where: { id: packId }, include: { tarifs: true } });
  return pack ? sansDecimal(pack) : null;
}

export async function listerPacksAvecTarifs() {
  const packs = await db.pack.findMany({ where: { actif: true }, include: { tarifs: true }, orderBy: { createdAt:"asc" } });
  return sansDecimal(packs);
}

/**
 * Les formules telles que la direction les vend : à côté du tarif plein, le
 * prix que la promotion en cours donne réellement au client.
 */
export async function listerFormulesAVendre() {
  const [packs, promos] = await Promise.all([listerPacksAvecTarifs(), promotionsEnCours()]);
  return packs.map((p) => ({
    ...p,
    tarifs: p.tarifs.map((t) => {
      const retenue = meilleurePromotion(t.prix, promos, p.id);
      return { categorie: t.categorie, prix: t.prix, prixPromo: retenue?.prix ?? null, promotion: retenue?.promotion.nom ?? null };
    }),
  }));
}

export async function listerOptionsActives() {
  return sansDecimal(await db.option.findMany({ where: { actif: true }, orderBy: [{ ordre: "asc" }, { createdAt:"asc" }] }));
}

const INCLUDE_RDV = {
  client: true,
  vehicule: true,
  adresse: true,
  pack: true,
  secteur: true,
  operateur: true,
  options: { include: { option: true } },
  candidatures: { orderBy: { rang: "asc" }, include: { operateur: { include: { secteur: true } } } },
  // La société, quand il y en a une : l'agenda doit pouvoir l'annoncer.
  entreprise: { select: { id: true, raisonSociale: true, logoUrl: true } },
} satisfies Prisma.RendezVousInclude;

export async function rendezVousAvecRelations(id: string) {
  const rdv = await db.rendezVous.findUnique({ where: { id }, include: INCLUDE_RDV });
  return rdv ? versRdv(rdv) : null;
}

export async function listerRendezVousAvecRelations(where: Prisma.RendezVousWhereInput = {}) {
  const rdvs = await db.rendezVous.findMany({ where, include: INCLUDE_RDV, orderBy: { dateHeure: "asc" } });
  return rdvs.map(versRdv);
}

export type RdvComplet = NonNullable<Awaited<ReturnType<typeof rendezVousAvecRelations>>>;

// L'utilisateur auteur du devis est réduit aux champs d'affichage : jamais
// le hash du mot de passe dans une réponse.
const INCLUDE_DEVIS = {
  pack: true,
  creePar: { select: { id: true, email: true, role: true } },
} satisfies Prisma.DevisInclude;

async function avecOptions<T extends { optionIds: string[] }>(devis: T) {
  const options = sansDecimal(await db.option.findMany({ where: { id: { in: devis.optionIds } } }));
  return { ...devis, options };
}

export async function devisAvecRelations(id: string) {
  const devis = await db.devis.findUnique({ where: { id }, include: INCLUDE_DEVIS });
  return devis ? avecOptions(versDevis(devis)) : null;
}

export async function listerDevisAvecRelations() {
  const devis = await db.devis.findMany({ include: INCLUDE_DEVIS, orderBy: { createdAt: "desc" } });
  return Promise.all(devis.map((d) => avecOptions(versDevis(d))));
}

export type DevisComplet = NonNullable<Awaited<ReturnType<typeof devisAvecRelations>>>;

// --- Promotions : les règles de calcul sont dans src/lib/promotions.ts ---

function versRegle(ligne: {
  id: string;
  packId: string | null;
  nom: string;
  mention: string | null;
  type: TypeRemise;
  valeur: { toNumber: () => number } | number;
  debut: Date | null;
  fin: Date | null;
  actif: boolean;
}): ReglePromotion {
  return {
    ...ligne,
    valeur: typeof ligne.valeur === "number" ? ligne.valeur : ligne.valeur.toNumber(),
  };
}

/**
 * Les promotions en cours, prêtes pour le calcul. Les opérations
 * programmées et terminées ne sortent pas d'ici : le prix public ne doit
 * pas dépendre d'un filtre oublié plus loin.
 */
export async function promotionsEnCours(tx: Tx = db, maintenant = new Date()): Promise<ReglePromotion[]> {
  const lignes = await tx.promotion.findMany({
    where: {
      actif: true,
      AND: [
        { OR: [{ debut: null }, { debut: { lte: maintenant } }] },
        { OR: [{ fin: null }, { fin: { gte: maintenant } }] },
      ],
    },
    orderBy: { createdAt: "asc" },
  });
  return lignes.map(versRegle);
}

/** Toutes les promotions, pour le back-office : l'historique se consulte. */
export async function listerPromotions(tx: Tx = db) {
  const lignes = await tx.promotion.findMany({
    include: { pack: { select: { nom: true } } },
    orderBy: [{ actif: "desc" }, { createdAt: "desc" }],
  });
  return lignes.map((l) => ({ ...versRegle(l), pack: l.pack?.nom ?? null }));
}

/** La promotion applicable à un tarif donné, lue en base. */
export async function promotionApplicable(
  packId: string,
  prix: number,
  tx: Tx = db,
  maintenant = new Date()
) {
  return meilleurePromotion(prix, await promotionsEnCours(tx, maintenant), packId, maintenant);
}
