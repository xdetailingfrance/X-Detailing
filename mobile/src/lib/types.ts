// Réponses du serveur (src/lib/mobile.ts et src/app/api/** du site). Les
// dates arrivent en texte ISO.
export type Statut =
  | "EN_ATTENTE" | "CONFIRME" | "EN_ROUTE" | "ARRIVE" | "CONTROLE" | "PHOTOS_AVANT" | "LAVAGE"
  | "PHOTOS_APRES" | "PAIEMENT" | "EN_COURS" | "TERMINE" | "ANNULE";
export type Role =
  | "OWNER" | "RESPONSABLE" | "COMMERCIAL" | "OPERATEUR" | "COMPTABLE"
  | "PRO_RESPONSABLE" | "PRO_UTILISATEUR" | "PRO_COMPTABLE";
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
  operateur: { id: string; prenom: string; nom: string } | null;
  entreprise: { raisonSociale: string } | null;
  permissions: string[];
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
  acompteStatut: "EN_ATTENTE_PAIEMENT" | "PAYE" | null;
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
