// Types métier de l'application, dérivés du schéma Prisma
// (prisma/schema.prisma) : mêmes champs que les tables, montants convertis
// en nombres (euros) et champs JSON typés.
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
 * Identifiant d'emplacement, et non cadrage imposé.
 *
 * Les quatre valeurs étaient à l'origine quatre angles obligatoires. En
 * pratique l'opérateur avait besoin de photographier ce qui comptait sur ce
 * véhicule-là — un coffre, un moteur, une rayure — et se retrouvait à
 * remplir des cases qui ne décrivaient pas ses clichés.
 *
 * Elles ne servent plus que de clés : quatre emplacements, un chemin de
 * stockage stable, et c'est `libelle` qui dit ce que montre la photo. Les
 * noms sont conservés tels quels pour que les prestations déjà en base
 * restent lisibles sans migration de leur JSON.
 */
export type AnglePhoto = "AVANT" | "ARRIERE" | "COTE_GAUCHE" | "COTE_DROIT";
export const ANGLES_PHOTO: AnglePhoto[] = ["AVANT", "ARRIERE", "COTE_GAUCHE", "COTE_DROIT"];

/** Libellé proposé par défaut sur chaque emplacement. L'opérateur le remplace. */
export const LIBELLE_ANGLE_PHOTO: Record<AnglePhoto, string> = {
  AVANT: "Avant",
  ARRIERE: "Arrière",
  COTE_GAUCHE: "Côté gauche",
  COTE_DROIT: "Côté droit",
};

/**
 * Ce que montre la photo : la saisie de l'opérateur si elle existe, sinon le
 * libellé proposé par défaut.
 *
 * Une photo sans étiquette ne prouve rien en cas de litige — on sait qu'elle
 * a été prise, pas ce qu'elle cadre. Le repli garantit qu'il y en a toujours
 * une, y compris sur les prestations antérieures à ce champ.
 */
export function libellePhoto(photo: { angle: AnglePhoto; libelle?: string | null }): string {
  return photo.libelle?.trim() || LIBELLE_ANGLE_PHOTO[photo.angle];
}

export type PhotoPrestation = {
  /** Emplacement, pas cadrage : voir AnglePhoto. */
  angle: AnglePhoto;
  /**
   * Ce que montre la photo, saisi par l'opérateur. `null` tant qu'il n'a
   * rien écrit, et sur les prestations antérieures à ce champ.
   */
  libelle?: string | null;
  prise: boolean;
  prisAt: Date | null;
  /**
   * Emplacement de l'image dans le stockage privé, jamais une URL publique :
   * ces clichés montrent une plaque d'immatriculation devant un domicile. Ils
   * ne sont servis que par une route qui vérifie l'appelant.
   *
   * `null` sur les prestations antérieures à la prise de vue réelle : l'angle
   * était alors coché sans qu'aucune image existe.
   */
  chemin: string | null;
};

export function photosInitiales(): PhotoPrestation[] {
  return ANGLES_PHOTO.map((angle) => ({ angle, libelle: null, prise: false, prisAt: null, chemin: null }));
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

export type Devis = Omit<SansDecimal<Db.Devis>, "historique"> & {
  historique: EvenementHistorique[];
};

