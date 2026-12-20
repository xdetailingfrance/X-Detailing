/**
 * Le contrat en PDF.
 *
 * Un vrai document commercial : en-tête à la marque, articles numérotés,
 * clauses de protection, et deux signatures. Ce qui y figure vient de la
 * base — grille, durées, règles d'annulation, engagement — et les clauses
 * viennent du texte FIGÉ sur le contrat à son établissement
 * (`clausesJuridiques`). Rien n'est rédigé à l'impression : un contrat
 * imprimé deux fois doit dire deux fois la même chose, même si le modèle
 * a changé entre-temps.
 *
 * Les contrats établis avant l'arrivée des clauses n'en portent pas ; le
 * document le dit au lieu d'en inventer.
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { clausesDepuisTexte, type Clause } from "@/lib/clausesContrat";
import { ENTREPRISE, MENTIONS_PRO, adresseComplete } from "@/lib/entreprise";
import { formatParis } from "@/lib/heure";
import { euros, LIBELLE_STATUT_CONTRAT, type StatutContrat } from "@/lib/pro";

const A4 = { largeur: 595.28, hauteur: 841.89 };
const MARGE = 48;
const NOIR = rgb(0.1, 0.1, 0.12);
const GRIS = rgb(0.42, 0.42, 0.47);
const TRAIT = rgb(0.82, 0.82, 0.85);
const VIOLET = rgb(0.49, 0.29, 0.86);

export type ContratImprimable = {
  version: number;
  statut: StatutContrat;
  dateDebut: Date;
  dateFin: Date | null;
  dureeMois: number | null;
  tacitReconduction: boolean;
  preavisJours: number;
  exclusivite: boolean;
  perimetreExclusivite: string | null;
  clauseExclusivite: string | null;
  clausesJuridiques: string | null;
  remiseDureePourcent: number;
  modeValidation: string;
  delaiMinHeures: number;
  horizonJours: number;
  annulationGratuiteHeures: number;
  annulationPourcent: number;
  echeanceJours: number;
  tauxTva: number;
  volumeMensuel: number | null;
  tamponTrajetMinutes: number;
  signeLe: Date | null;
  signataire: string | null;
  signatureDataUrl: string | null;
  contresigneLe: Date | null;
  contresignataire: string | null;
  contresignatureDataUrl: string | null;
  tarifs: { packNom: string; categorie: string | null; prixHt: number; dureeMinutes: number }[];
  supplements: { libelle: string; prixHt: number }[];
};

export type SocieteImprimable = {
  raisonSociale: string;
  siret: string;
  tvaIntra: string | null;
  adresseSiege: string | null;
  codePostalSiege: string | null;
  villeSiege: string | null;
};

/**
 * Le logo, lu une fois et gardé.
 *
 * Son absence n'empêche pas d'imprimer : un contrat sans logo reste un
 * contrat, un contrat qui n'a pas pu être généré n'est rien.
 */
let logoCache: Uint8Array | null | undefined;
async function logo(): Promise<Uint8Array | null> {
  if (logoCache !== undefined) return logoCache;
  try {
    logoCache = new Uint8Array(await readFile(path.join(process.cwd(), "public/marque/logo-360.png")));
  } catch {
    logoCache = null;
  }
  return logoCache;
}

export async function genererContratPdf(
  contrat: ContratImprimable,
  societe: SocieteImprimable
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`Contrat ${societe.raisonSociale} — version ${contrat.version}`);
  doc.setProducer(ENTREPRISE.raisonSociale);
  let page = doc.addPage([A4.largeur, A4.hauteur]);
  const normal = await doc.embedFont(StandardFonts.Helvetica);
  const gras = await doc.embedFont(StandardFonts.HelveticaBold);
  const italique = await doc.embedFont(StandardFonts.HelveticaOblique);
  const largeurUtile = A4.largeur - 2 * MARGE;

  let y = A4.hauteur - MARGE;
  const ecrire = (
    texte: string,
    options: { x?: number; taille?: number; police?: PDFFont; couleur?: typeof NOIR; droite?: number } = {}
  ) => {
    const taille = options.taille ?? 9;
    const police = options.police ?? normal;
    const x = options.droite != null ? options.droite - police.widthOfTextAtSize(texte, taille) : (options.x ?? MARGE);
    page.drawText(texte, { x, y, size: taille, font: police, color: options.couleur ?? NOIR });
  };
  const trait = (epaisseur = 0.7, couleur = TRAIT) =>
    page.drawLine({
      start: { x: MARGE, y },
      end: { x: A4.largeur - MARGE, y },
      thickness: epaisseur,
      color: couleur,
    });

  // Une page qui déborde se poursuit au lieu d'écrire dans le vide. La
  // marge basse est plus haute que la marge haute : le pied de page y
  // sera posé à la fin.
  const place = (hauteur: number) => {
    if (y - hauteur > MARGE + 24) return;
    page = doc.addPage([A4.largeur, A4.hauteur]);
    y = A4.hauteur - MARGE;
  };

  /** Un paragraphe se coupe à la largeur utile : pdf-lib ne le fait pas. */
  const paragraphe = (
    texte: string,
    options: { taille?: number; police?: PDFFont; couleur?: typeof NOIR; retrait?: number } = {}
  ) => {
    const taille = options.taille ?? 8.5;
    const police = options.police ?? normal;
    const retrait = options.retrait ?? 0;
    const largeur = largeurUtile - retrait;
    let ligne = "";
    const poser = () => {
      place(14);
      ecrire(ligne, { taille, police, couleur: options.couleur, x: MARGE + retrait });
      y -= 11.5;
    };
    for (const mot of texte.split(/\s+/)) {
      const essai = ligne ? `${ligne} ${mot}` : mot;
      if (police.widthOfTextAtSize(essai, taille) > largeur) {
        poser();
        ligne = mot;
      } else {
        ligne = essai;
      }
    }
    if (ligne) poser();
  };

  /** Les articles se numérotent tout seuls : en insérer un ne renumérote rien à la main. */
  let numeroArticle = 0;
  const article = (titre: string) => {
    numeroArticle += 1;
    place(46);
    y -= 16;
    ecrire(`ARTICLE ${numeroArticle} — ${titre.toUpperCase()}`, { taille: 8.5, police: gras });
    y -= 6;
    trait();
    y -= 14;
  };

  const champ = (libelle: string, valeur: string) => {
    place(16);
    ecrire(libelle, { taille: 8.5, couleur: GRIS });
    ecrire(valeur, { taille: 8.5, droite: A4.largeur - MARGE });
    y -= 14;
  };

  // ---------------------------------------------------------------- en-tête
  const marque = await logo();
  if (marque) {
    try {
      const image = await doc.embedPng(marque);
      const hauteur = 36;
      const largeur = (image.width / image.height) * hauteur;
      page.drawImage(image, { x: MARGE, y: y - hauteur + 14, width: largeur, height: hauteur });
      ecrire(ENTREPRISE.raisonSociale, { taille: 15, police: gras, x: MARGE + largeur + 10 });
    } catch {
      ecrire(ENTREPRISE.raisonSociale, { taille: 15, police: gras });
    }
  } else {
    ecrire(ENTREPRISE.raisonSociale, { taille: 15, police: gras });
  }
  ecrire("CONTRAT DE PRESTATIONS DE SERVICES", { taille: 9, police: gras, droite: A4.largeur - MARGE });
  y -= 14;
  ecrire(`Version ${contrat.version} · ${LIBELLE_STATUT_CONTRAT[contrat.statut]}`, {
    taille: 8,
    couleur: GRIS,
    droite: A4.largeur - MARGE,
  });
  y -= 10;
  trait(1.2, VIOLET);
  y -= 16;

  // --------------------------------------------------------------- parties
  ecrire("ENTRE LES SOUSSIGNÉS", { taille: 7.5, couleur: GRIS });
  y -= 16;

  ecrire(ENTREPRISE.raisonSociale, { police: gras, taille: 10 });
  y -= 12;
  ecrire(`${ENTREPRISE.formeJuridique} au capital de ${ENTREPRISE.capital}`, { taille: 8.5, couleur: GRIS });
  y -= 11;
  ecrire(adresseComplete(), { taille: 8.5, couleur: GRIS });
  y -= 11;
  ecrire(`SIRET ${ENTREPRISE.siret} · ${ENTREPRISE.rcs} · TVA ${ENTREPRISE.tva}`, { taille: 8.5, couleur: GRIS });
  y -= 11;
  ecrire("ci-après « le Prestataire », d'une part,", { taille: 8.5, police: italique });
  y -= 20;

  ecrire(societe.raisonSociale, { police: gras, taille: 10 });
  y -= 12;
  if (societe.adresseSiege) {
    ecrire(`${societe.adresseSiege}, ${societe.codePostalSiege ?? ""} ${societe.villeSiege ?? ""}`.trim(), {
      taille: 8.5,
      couleur: GRIS,
    });
    y -= 11;
  }
  ecrire(`SIRET ${societe.siret}${societe.tvaIntra ? ` · TVA ${societe.tvaIntra}` : ""}`, {
    taille: 8.5,
    couleur: GRIS,
  });
  y -= 11;
  ecrire("ci-après « le Client », d'autre part.", { taille: 8.5, police: italique });
  y -= 10;

  // ---------------------------------------------------------------- objet
  article("Objet");
  paragraphe(
    `Le présent contrat a pour objet de définir les conditions dans lesquelles le Prestataire réalise, pour le compte du Client et sur les sites d'intervention convenus, des prestations de nettoyage et de préparation de véhicules. Il fixe la grille tarifaire applicable, les modalités de réservation et les conditions de règlement.`
  );

  // ------------------------------------------------------------- tarifs
  article("Conditions financières");
  if (contrat.tarifs.length === 0) {
    paragraphe("Aucun tarif n'est encore posé : le contrat ne permet pas de réserver.", { couleur: GRIS });
  }
  for (const tarif of contrat.tarifs) {
    place(16);
    ecrire(
      `${tarif.packNom}${tarif.categorie ? ` · ${tarif.categorie.toLowerCase()}` : ""} — ${tarif.dureeMinutes} min sur place`,
      { taille: 8.5 }
    );
    ecrire(`${euros(tarif.prixHt)} HT`, { taille: 8.5, police: gras, droite: A4.largeur - MARGE });
    y -= 14;
  }
  y -= 2;
  paragraphe(
    `Les prix s'entendent hors taxes, TVA de ${Math.round(contrat.tauxTva * 100)} % en sus. Ils sont figés au moment de la réservation : une modification ultérieure de la grille ne s'applique qu'aux rendez-vous posés après elle.`
  );
  if (contrat.remiseDureePourcent > 0) {
    champ("Remise liée à la durée d'engagement", `${contrat.remiseDureePourcent} % sur la grille`);
  }

  if (contrat.supplements.length > 0) {
    y -= 6;
    ecrire("Suppléments prévus", { taille: 8.5, police: gras });
    y -= 14;
    for (const supplement of contrat.supplements) {
      place(16);
      ecrire(supplement.libelle, { taille: 8.5 });
      ecrire(`${euros(supplement.prixHt)} HT`, { taille: 8.5, droite: A4.largeur - MARGE });
      y -= 14;
    }
    y -= 2;
    paragraphe(
      "Un supplément n'est facturé que s'il a été constaté sur place, et il est accompagné d'une photo justificative consultable dans l'Espace Pro."
    );
  }

  // --------------------------------------------------------- réservation
  article("Réservation et annulation");
  champ("Validation des rendez-vous", contrat.modeValidation === "AUTOMATIQUE" ? "Automatique" : "Manuelle");
  champ("Délai minimum avant intervention", `${contrat.delaiMinHeures} heures`);
  champ("Horizon de réservation", `${contrat.horizonJours} jours`);
  champ(
    "Annulation sans frais",
    `jusqu'à ${contrat.annulationGratuiteHeures} h avant${
      contrat.annulationPourcent > 0 ? `, puis ${contrat.annulationPourcent} % de la prestation` : ", puis sans frais"
    }`
  );
  if (contrat.volumeMensuel) champ("Volume mensuel attendu", `${contrat.volumeMensuel} véhicules`);
  y -= 2;
  paragraphe(
    "Les réservations se font depuis l'Espace Pro du Client, sur les disponibilités réelles du Prestataire. Le Client désigne pour chaque intervention le site concerné, le véhicule et la personne à contacter sur place."
  );

  // --------------------------------------------------------- facturation
  article("Facturation et règlement");
  champ("Échéance", `${contrat.echeanceJours} jours à compter de l'émission`);
  champ("Moyen de règlement", "Virement bancaire");
  champ("Relevé mensuel", "Adressé le premier du mois pour le mois écoulé");
  y -= 2;
  paragraphe(`${MENTIONS_PRO.penalitesRetard} ${MENTIONS_PRO.indemniteRecouvrement} ${MENTIONS_PRO.escompte}`);

  // --------------------------------------------------------------- durée
  article("Durée");
  champ("Prise d'effet", formatParis(contrat.dateDebut, { dateStyle: "long" }));
  champ("Durée", contrat.dureeMois ? `${contrat.dureeMois} mois` : "Sans engagement de durée");
  if (contrat.dateFin) champ("Échéance du terme", formatParis(contrat.dateFin, { dateStyle: "long" }));
  champ(
    "Reconduction",
    contrat.tacitReconduction
      ? `Tacite, sauf dénonciation ${contrat.preavisJours} jours avant le terme`
      : "Aucune : le contrat prend fin au terme"
  );

  // ------------------------------------------------------------- clauses
  const clauses: Clause[] = contrat.clausesJuridiques?.trim()
    ? clausesDepuisTexte(contrat.clausesJuridiques)
    : [];
  for (const clause of clauses) {
    article(clause.titre);
    for (const alinea of clause.alineas) {
      paragraphe(alinea);
      y -= 3;
    }
  }
  if (clauses.length === 0 && contrat.exclusivite) {
    // Un contrat antérieur aux clauses : on imprime ce qu'il porte, et
    // rien de plus. Inventer ici reviendrait à lui ajouter après coup des
    // engagements que personne n'a acceptés.
    article("Exclusivité commerciale");
    champ("Périmètre", contrat.perimetreExclusivite ?? "non précisé");
    y -= 2;
    paragraphe(
      contrat.clauseExclusivite?.trim() ||
        "Le texte de la clause n'a pas encore été arrêté. Il sera annexé au présent contrat avant signature."
    );
  }

  // ---------------------------------------------------------- signatures
  place(190);
  y -= 16;
  ecrire("SIGNATURES", { taille: 7.5, couleur: GRIS });
  y -= 6;
  trait();
  y -= 16;
  paragraphe(
    `Fait en deux exemplaires originaux. Chaque partie reconnaît avoir pris connaissance de l'intégralité des stipulations qui précèdent et les accepter.`,
    { police: italique }
  );
  y -= 10;

  const colonnes = [
    {
      intitule: "Pour le Prestataire",
      societe: ENTREPRISE.raisonSociale,
      le: contrat.contresigneLe,
      qui: contrat.contresignataire,
      image: contrat.contresignatureDataUrl,
      x: MARGE,
    },
    {
      intitule: "Pour le Client",
      societe: societe.raisonSociale,
      le: contrat.signeLe,
      qui: contrat.signataire,
      image: contrat.signatureDataUrl,
      x: A4.largeur / 2 + 10,
    },
  ];

  const hautDesColonnes = y;
  let basLePlusBas = y;
  for (const colonne of colonnes) {
    y = hautDesColonnes;
    ecrire(colonne.intitule, { taille: 8, police: gras, x: colonne.x });
    y -= 12;
    ecrire(colonne.societe, { taille: 8, couleur: GRIS, x: colonne.x });
    y -= 14;

    if (colonne.le) {
      ecrire(`Signé le ${formatParis(colonne.le, { dateStyle: "long" })}`, { taille: 8, x: colonne.x });
      y -= 11;
      if (colonne.qui) {
        ecrire(colonne.qui, { taille: 8, couleur: GRIS, x: colonne.x });
        y -= 11;
      }
      if (colonne.image?.startsWith("data:image/png")) {
        try {
          const image = await doc.embedPng(colonne.image);
          const largeur = 140;
          const hauteur = Math.min(50, (image.height / image.width) * largeur);
          page.drawImage(image, { x: colonne.x, y: y - hauteur, width: largeur, height: hauteur });
          y -= hauteur + 4;
        } catch {
          // Une signature illisible n'empêche pas d'imprimer le contrat.
        }
      }
    } else {
      y -= 44;
      page.drawLine({
        start: { x: colonne.x, y },
        end: { x: colonne.x + 190, y },
        thickness: 0.7,
        color: TRAIT,
      });
      y -= 11;
      ecrire("Signature précédée de « lu et approuvé »", { taille: 7, couleur: GRIS, x: colonne.x });
      y -= 11;
    }
    basLePlusBas = Math.min(basLePlusBas, y);
  }
  y = basLePlusBas;

  if (!contrat.signeLe || !contrat.contresigneLe) {
    y -= 10;
    place(20);
    paragraphe("Le contrat n'engage les parties qu'une fois revêtu des deux signatures.", {
      taille: 7.5,
      couleur: GRIS,
      police: italique,
    });
  }

  // -------------------------------------------------------- pieds de page
  // Posés à la fin : le nombre de pages n'est connu qu'ici.
  const pages = doc.getPages();
  pages.forEach((p: PDFPage, index: number) => {
    const pied = `${societe.raisonSociale} · Contrat version ${contrat.version}`;
    p.drawText(pied, { x: MARGE, y: MARGE - 16, size: 7, font: normal, color: GRIS });
    const numero = `${index + 1} / ${pages.length}`;
    p.drawText(numero, {
      x: A4.largeur - MARGE - normal.widthOfTextAtSize(numero, 7),
      y: MARGE - 16,
      size: 7,
      font: normal,
      color: GRIS,
    });
  });

  return doc.save();
}
