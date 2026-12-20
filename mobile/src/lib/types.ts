// Réponses du serveur (src/lib/mobile.ts et src/app/api/** du site). Les
// dates arrivent en texte ISO.
export type Statut =
  | "EN_ATTENTE" | "CONFIRME" | "EN_ROUTE" | "ARRIVE" | "CONTROLE" | "PHOTOS_AVANT" | "LAVAGE"
  | "PHOTOS_APRES" | "PAIEMENT" | "EN_COURS" | "TERMINE" | "ANNULE";
export type Role =
  | "OWNER" | "RESPONSABLE" | "COMMERCIAL" | "OPERATEUR" | "COMPTABLE"
  | "PRO_RESPONSABLE" | "PRO_UTILISATEUR" | "PRO_COMPTABLE" | "CLIENT";
export type Categorie = "CITADINE" | "BERLINE" | "SUV" | "MONOSPACE" | "UTILITAIRE";
export const CATEGORIES: { valeur: Categorie; libelle: string }[] = [
  { valeur: "CITADINE", libelle: "Citadine" },
  { valeur: "BERLINE", libelle: "Berline" },
  { valeur: "SUV", libelle: "SUV" },
  { valeur: "MONOSPACE", libelle: "Monospace" },
  { valeur: "UTILITAIRE", libelle: "Utilitaire" },
];

export type Compte = {
  email: string;
  role: Role;
  nom: string | null;
  operateur: { id: string; prenom: string; nom: string; licencie?: boolean } | null;
  entreprise: { raisonSociale: string } | null;
  permissions: string[];
  client?: { prenom: string; nom: string; telephone: string } | null;
};

export type LigneRdv = {
  id: string;
  dateHeure: string;
  dureeMinutes: number;
  statut: Statut;
  client: string;
  pro: boolean;
  vehicule: string | null;
  immatriculation: string | null;
  prestation: string;
  ville: string;
  operateur: { id: string; prenom: string } | null;
  prixTotal: number;
  aEncaisser: number;
  acompteStatut: "EN_ATTENTE_PAIEMENT" | "AUTORISE" | "PAYE" | "LIBERE" | null;
  /** Passé cette heure sans acceptation, la demande s'annule. */
  reponseAvant: string | null;
  acompte: number;
};

export type Photo = { cle: string; libelle: string; disponible: boolean };

export type Dossier = LigneRdv & {
  categorie: Categorie;
  contact: { prenom: string; nom: string; telephone: string; email: string | null };
  clientId: string;
  adresse: {
    adresse: string; codePostal: string | null; ville: string;
    latitude: number | null; longitude: number | null; instructions: string | null;
  };
  contactSurPlace: string | null;
  emplacementCles: string | null;
  pretPour: string | null;
  notes: string | null;
  etapes: string[];
  etapesFaites: string[];
  suitEnDirect: boolean;
  messages: { id: string; texte: string }[];
  prixHt: number | null;
  acompteRegle: number;
  ajustements: { montant: number; motif: string }[];
  degats: string[];
  photosAvant: Photo[];
  photosApres: Photo[];
  signatureControleAt: string | null;
  signatureFinAt: string | null;
  lavageDemarreAt: string | null;
  modePaiement: "CARTE" | "ESPECES" | null;
  lienPaiementEnvoyeAt: string | null;
  paiementConfirmeAt: string | null;
  numeroFacture: string | null;
};

export type StatutPaiement = "A_PAYER" | "EN_RETARD" | "PARTIEL" | "PAYEE";

// Espace d'un particulier (src/lib/espaceClient.ts du site).
export type Lavage = {
  id: string; dateHeure: string; dureeMinutes: number; statut: Statut; packId: string; prestation: string;
  vehicule: string | null; categorie: Categorie; ville: string; prixTotal: number; acompteAPayer: boolean;
  /** La demande attend qu'un laveur l'accepte, jusqu'à cette heure. */
  reponseAvant: string | null;
};
export type PhotoLavage = { libelle: string; chemin: string };
export type DetailLavage = Lavage & {
  options: string[]; immatriculation: string | null;
  adresse: { adresse: string; codePostal: string | null; ville: string };
  operateur: string | null; acompte: number; acompteRegle: number; acompteRendu: boolean; fraisDeplacement: number; resteAPayer: number;
  numeroFacture: string | null; facture: string | null; suivi: string | null;
  photosAvant: PhotoLavage[]; photosApres: PhotoLavage[];
  note: number | null; avisGoogle: string; confirmeParSms: boolean;
};
/** Un lavage proposé : ce qu'il faut pour décider, rien du client. */
export type DemandeLavage = {
  id: string; etat: "LIBRE"; dateHeure: string; dureeMinutes: number; ville: string; codePostal: string | null; prestation: string;
  categorie: Categorie; vehicule: string | null; options: string[]; distanceKm: number | null; elargirAt: string | null;
};
export type Point = { latitude: number; longitude: number };
export type SuiviLavage = {
  id: string; statut: Statut; dateHeure: string; dureeMinutes: number; prestation: string; operateur: string | null;
  destination: { adresse: string; latitude: number | null; longitude: number | null };
  /** Présent seulement pendant le trajet. `trace` : [longitude, latitude]. */
  trajet: (Point & { positionAt: string | null; distanceKm: number | null; minutes: number | null; trace: [number, number][] }) | null;
  departA: string | null; lavageA: string | null;
  noteOperateur: number | null; degats: string[]; controleSigneA: string | null; finSigneeA: string | null;
  etapes: { libelle: string; faite: boolean }[]; messages: { id: string; texte: string; createdAt: string }[];
  photosAvant: PhotoLavage[]; photosApres: PhotoLavage[];
  prixTotal: number; acompteRegle: number; resteAPayer: number; payeA: string | null; modePaiement: "CARTE" | "ESPECES" | null;
  paiementEnLigne: boolean; numeroFacture: string | null; note: number | null; avisGoogle: string;
};
export type Lieu = { adresse: string; codePostal: string; ville: string };
export type AccueilClient = {
  aVenir: Lavage[]; historique: Lavage[];
  adresses: { adresse: string; codePostal: string | null; ville: string }[];
  vehicules: { categorie: Categorie; marque: string | null; modele: string | null }[];
};
export type Prestation = {
  packId: string; titre: string; surtitre: string | null; plusChoisie: boolean; accroche: string; duree: string;
  lignes: { type: "texte" | "titre" | "point"; texte: string }[];
  tarifs: { categorie: Categorie; prix: number; prixPlein: number }[];
  promotion: { nom: string; mention: string } | null;
};
export type Catalogue = {
  prestations: Prestation[];
  options: { id: string; nom: string; prix: number; groupe: string | null; unite: string | null; quantiteMax: number }[];
  zone: { offertKm: number; maxKm: number };
  horizonJours: number; tauxAcompte: number; paiementEnLigne: boolean;
};
