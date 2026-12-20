// Types métier de l'application, dérivés du schéma Prisma
// (prisma/schema.prisma) : mêmes champs que les tables, montants convertis
// en nombres (euros) et champs JSON typés.
import type { LigneDevis } from "@/lib/devisSociete";
import type * as Db from "@/generated/prisma/client";
import type { Prisma } from "@/generated/prisma/client";

export type {
  CategorieVehicule,
  StatutOperateur,
  StatutRendezVous,
  SourceRendezVous,
  RoleUtilisateur,
  ModePaiement,
  StatutAcompte,
  StatutDevis,
  TypeClientDevis,
  MotifSms,
  StatutSms,
} from "@/generated/prisma/client";

// Remplace récursivement les Decimal Prisma par des nombres.
export type SansDecimal<T> = T extends Prisma.Decimal
  ? number
  : T extends Date
    ? T
    : T extends Array<infer U>
      ? SansDecimal<U>[]
      : T extends object
        ? { [K in keyof T]: SansDecimal<T[K]> }
        : T;

/**
 * Photos d'une prestation : une liste libre, pas des emplacements imposés.
 *
 * Il y avait quatre cases — avant, arrière, côté gauche, côté droit — et il
 * fallait les quatre pour avancer. L'opérateur voulait photographier ce qui
 * comptait sur CE véhicule-là (un coffre, une rayure, un moteur), et se
 * retrouvait à remplir des cases qui ne décrivaient pas ses clichés. Pire :
 * sans les quatre, l'étape ne se validait pas, et une prestation où les
 * photos étaient impossibles restait bloquée.
 *
 * Désormais : autant de photos qu'on veut, l'étiquette dit ce que montre
 * chacune, et aucune n'est exigée pour continuer. L'absence de relevé est
 * inscrite à l'historique — c'est une information, pas un blocage.
 */
export type PhotoPrestation = {
  /**
   * Clé de stockage, stable et sans signification métier. Les dossiers
   * antérieurs utilisent leur ancien angle (AVANT, COTE_GAUCHE…) : leurs
   * images restent servies par la même URL.
   */
  cle: string;
  /** Ce que montre la photo, saisi par l'opérateur. */
  libelle: string | null;
  prisAt: Date | null;
  /**
   * Emplacement de l'image dans le stockage privé, jamais une URL publique :
   * ces clichés montrent une plaque d'immatriculation devant un domicile. Ils
   * ne sont servis que par une route qui vérifie l'appelant.
   *
   * `null` sur les prestations antérieures à la prise de vue réelle.
   */
  chemin: string | null;
};

/** Ce que montre la photo, ou un repli numéroté. */
export function libellePhoto(photo: { libelle?: string | null }, rang = 0): string {
  return photo.libelle?.trim() || `Photo ${rang + 1}`;
}

/** Une prestation commence sans aucune photo. */
export function photosInitiales(): PhotoPrestation[] {
  return [];
}



/**
 * Correction de montant décidée pendant ou après la prestation.
 *
 * Positive (temps supplémentaire, option ajoutée sur place) ou négative
 * (prestation annoncée mais non réalisée, geste commercial). Chacune
 * apparaît en ligne distincte sur la facture avec son motif : un client qui
 * compare avec son devis doit retrouver d'où vient chaque euro, et un
 * comptable aussi.
 */
export type Ajustement = {
  montant: number;
  motif: string;
  poseAt: Date;
};

export type EvenementHistorique = {
  horodatage: Date;
  libelle: string;
};

export type Utilisateur = Db.Utilisateur;
export type Secteur = Db.Secteur;
export type Client = Db.Client;
export type Adresse = Db.Adresse;
export type Vehicule = Db.Vehicule;
export type Operateur = Db.Operateur;
export type Pack = Db.Pack;
export type PackTarif = SansDecimal<Db.PackTarif>;
export type Option = SansDecimal<Db.Option>;
export type RendezVousOption = SansDecimal<Db.RendezVousOption>;
export type AffectationCandidat = Db.AffectationCandidat;
export type DepensesMensuelles = SansDecimal<Db.DepensesMensuelles>;
export type Sms = Db.Sms;

export type RendezVous = Omit<
  SansDecimal<Db.RendezVous>,
  "historique" | "photosAvant" | "photosApres" | "ajustements"
> & {
  historique: EvenementHistorique[];
  ajustements: Ajustement[];
  photosAvant: PhotoPrestation[];
  photosApres: PhotoPrestation[];
};

export type Devis = Omit<SansDecimal<Db.Devis>, "historique" | "lignes"> & {
  lignes: LigneDevis[] | null;
  historique: EvenementHistorique[];
};

