/**
 * Identité légale de l'entreprise — source unique.
 *
 * Reprise du registre du commerce : conditions générales, factures et devis
 * lisent ces valeurs, jamais une copie. Une facture qui porte un SIRET
 * différent de celui des conditions générales est une facture contestable.
 *
 * Les champs à null ne figurent pas au registre public. Ils s'affichent comme
 * manquants plutôt que d'être inventés : une mention légale fabriquée est pire
 * qu'une mention absente, parce qu'elle a l'air vraie.
 */
export const ENTREPRISE = {
  raisonSociale: "X DETAILING",
  formeJuridique: "Société par actions simplifiée unipersonnelle (SASU)",
  /** La même, en sigle, pour les mentions courtes (pied de page). */
  sigle: "SASU",
  siren: "131212250",
  siret: "13121225000016",
  tva: "FR92131212250",
  rcs: "RCS BORDEAUX",
  naf: { code: "45.20A", libelle: "Entretien et réparation de véhicules automobiles légers" },
  immatriculationLe: "01/10/2026",
  adresse: {
    ligne: "Chemin de Brondeau Parc de Citon B03",
    codePostal: "33370",
    ville: "Pompignac",
  },
  telephone: "+33 6 49 36 83 28",
  /** Au format attendu par wa.me : international, sans espace ni « + ». */
  whatsapp: "33649368328",

  /**
   * Formulaire d'avis de la fiche Google Business, ouvert directement.
   *
   * Le lien de partage fourni par Google (share.google/…) mène à une page de
   * résultats où le client doit encore trouver « Rédiger un avis » : la
   * moitié abandonne là. Celui-ci ouvre la boîte de dialogue d'avis.
   *
   * Construit depuis le placeId de la fiche, ChIJEzMakwWxtmgRyql-ew6fdeA
   * (kgmid /g/11zzdwtk6b, CID 16174008521321261514). Si un jour il n'ouvrait
   * pas la bonne fiche, c'est ici qu'on le change — nulle part ailleurs.
   */
  avisGoogle: "https://search.google.com/local/writereview?placeid=ChIJEzMakwWxtmgRyql-ew6fdeA",

  /**
   * La fiche elle-même, pas le formulaire d'avis. Déclarée en `sameAs` dans
   * les données structurées : c'est ce qui dit aux moteurs que le site et la
   * fiche Google sont la même entreprise.
   */
  ficheGoogle: "https://www.google.com/maps/place/?q=place_id:ChIJEzMakwWxtmgRyql-ew6fdeA",

  // Non publiés au registre : renseignés par la direction.
  capital: "1 000 €" as string | null,
  email: "contact@xdetailing.fr" as string | null,

  /**
   * Régime de TVA, qui décide de ce que porte une facture : un taux et une
   * ventilation HT/TVA/TTC, ou la mention « TVA non applicable, art. 293 B
   * du CGI ». null tant que la direction ne l'a pas tranché — une facture
   * qui annonce un taux faux est une facture à refaire, et l'oubli de la
   * mention en franchise l'est tout autant. Rien n'est deviné depuis le
   * numéro de TVA : en avoir un ne signifie pas facturer la TVA.
   */
  regimeTva: { type: "ASSUJETTI", taux: 0.2 } as { type: "FRANCHISE" } | { type: "ASSUJETTI"; taux: number } | null,

  /**
   * Coordonnées bancaires portées par les factures professionnelles.
   *
   * Lues dans l'environnement, jamais écrites ici : le dépôt est public,
   * et un IBAN moissonné sur GitHub n'est pas de la même nature qu'un
   * IBAN imprimé sur la facture d'un client identifié. Il ne permet pas
   * de prélever sans mandat, mais un prélèvement frauduleux se conteste —
   * autant ne pas l'exposer.
   *
   * Non renseignées, elles valent null et la facture le signale : mieux
   * vaut une facture qui annonce la coordonnée manquante qu'une facture
   * qui réclame un virement sans dire où l'envoyer.
   */
  iban: (process.env.FACTURATION_IBAN?.trim() || null) as string | null,
  bic: (process.env.FACTURATION_BIC?.trim() || null) as string | null,
} as const;

/**
 * Mentions obligatoires entre professionnels (articles L441-9 et D441-5 du
 * code de commerce). Elles n'ont pas lieu d'être sur une facture à un
 * particulier — c'est pourquoi elles n'existaient pas jusqu'ici.
 *
 * Le taux de pénalité retenu est le minimum légal : trois fois le taux
 * d'intérêt légal. Il est écrit ici, à un seul endroit, pour qu'une
 * correction validée par l'expert-comptable se fasse en une ligne.
 */
export const MENTIONS_PRO = {
  penalitesRetard:
    "En cas de retard de paiement, des pénalités au taux de trois fois le taux d'intérêt légal sont exigibles le jour suivant la date de règlement figurant sur la facture.",
  indemniteRecouvrement:
    "Indemnité forfaitaire pour frais de recouvrement en cas de retard de paiement : 40 € (article D441-5 du code de commerce).",
  escompte: "Aucun escompte n'est accordé pour paiement anticipé.",
} as const;

export type VentilationTva =
  | { assujetti: false; mention: string }
  | { assujetti: true; taux: number; ht: number; tva: number; ttc: number };

/**
 * Ventile un montant TTC selon le régime, ou null si le régime n'est pas
 * renseigné — l'appelant doit alors le dire plutôt que d'afficher un total
 * sans mention de TVA.
 */
export function ventilerTva(montantTtc: number): VentilationTva | null {
  const regime = ENTREPRISE.regimeTva;
  if (!regime) return null;
  if (regime.type === "FRANCHISE") {
    return { assujetti: false, mention: "TVA non applicable, article 293 B du CGI" };
  }
  const ht = Math.round((montantTtc / (1 + regime.taux)) * 100) / 100;
  return {
    assujetti: true,
    taux: regime.taux,
    ht,
    tva: Math.round((montantTtc - ht) * 100) / 100,
    ttc: montantTtc,
  };
}

export function adresseComplete() {
  const { ligne, codePostal, ville } = ENTREPRISE.adresse;
  return `${ligne}, ${codePostal} ${ville}`;
}

/** Ce qui manque encore pour que les mentions légales soient complètes. */
export function mentionsManquantes(): string[] {
  const manquantes: string[] = [];
  if (!ENTREPRISE.capital) manquantes.push("capital social");
  if (!ENTREPRISE.email) manquantes.push("adresse e-mail de contact");
  if (!ENTREPRISE.regimeTva) manquantes.push("régime de TVA");
  return manquantes;
}

/**
 * Ce qui manque pour facturer un professionnel.
 *
 * Distinct des mentions légales générales : une facture à un particulier
 * est complète sans IBAN, celle d'un professionnel qui règle par virement
 * ne l'est pas.
 */
export function mentionsProManquantes(): string[] {
  const manquantes = mentionsManquantes();
  if (!ENTREPRISE.iban) manquantes.push("IBAN pour les virements");
  return manquantes;
}
