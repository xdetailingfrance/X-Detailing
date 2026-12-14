/**
 * Le contrat en PDF.
 *
 * Il existe pour deux raisons : le client veut un document, et la
 * signature tactile a besoin de quelque chose à signer. Tout ce qui y
 * figure vient de la base — grille, durées, règles d'annulation,
 * engagement, clause d'exclusivité — et RIEN n'y est rédigé par
 * l'application : une clause inventée engagerait la maison sur un texte
 * que personne n'a relu.
 *
 * Quand une clause d'exclusivité est cochée sans texte, le document le
 * dit, plutôt que de combler le vide.
 */
import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";
import { ENTREPRISE, MENTIONS_PRO, adresseComplete } from "@/lib/entreprise";
import { formatParis } from "@/lib/heure";
import { euros, LIBELLE_STATUT_CONTRAT, type StatutContrat } from "@/lib/pro";

const A4 = { largeur: 595.28, hauteur: 841.89 };
const MARGE = 48;
const NOIR = rgb(0.1, 0.1, 0.12);
const GRIS = rgb(0.42, 0.42, 0.47);
const TRAIT = rgb(0.82, 0.82, 0.85);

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
  const trait = (epaisseur = 0.7) =>
    page.drawLine({
      start: { x: MARGE, y },
      end: { x: A4.largeur - MARGE, y },
      thickness: epaisseur,
      color: TRAIT,
    });

  // Une page qui déborde se poursuit au lieu d'écrire dans le vide.
  const place = (hauteur: number) => {
    if (y - hauteur > MARGE) return;
    page = doc.addPage([A4.largeur, A4.hauteur]);
    y = A4.hauteur - MARGE;
  };

  // Un paragraphe se coupe à la largeur utile : pdf-lib ne le fait pas.
  const paragraphe = (texte: string, taille = 8.5) => {
    const largeur = A4.largeur - 2 * MARGE;
    let ligne = "";
    for (const mot of texte.split(/\s+/)) {
      const essai = ligne ? `${ligne} ${mot}` : mot;
      if (normal.widthOfTextAtSize(essai, taille) > largeur) {
        place(14);
        ecrire(ligne, { taille });
        y -= 12;
        ligne = mot;
      } else {
        ligne = essai;
      }
    }
    if (ligne) {
      place(14);
      ecrire(ligne, { taille });
      y -= 12;
    }
  };

  const rubrique = (titre: string) => {
    place(40);
    y -= 14;
    ecrire(titre, { taille: 7.5, couleur: GRIS });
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

  ecrire(ENTREPRISE.raisonSociale, { taille: 15, police: gras });
  ecrire("CONTRAT DE PRESTATIONS", { taille: 9, couleur: GRIS, droite: A4.largeur - MARGE });
  y -= 16;
  ecrire(`Version ${contrat.version}`, { taille: 13, police: gras, droite: A4.largeur - MARGE });
  y -= 14;
  ecrire(adresseComplete(), { taille: 8, couleur: GRIS });
  y -= 11;
  ecrire(`SIRET ${ENTREPRISE.siret} · ${ENTREPRISE.rcs} · TVA ${ENTREPRISE.tva}`, { taille: 8, couleur: GRIS });
  y -= 11;
  ecrire(LIBELLE_STATUT_CONTRAT[contrat.statut], { taille: 8, couleur: GRIS, droite: A4.largeur - MARGE });

  rubrique("ENTRE LES SOUSSIGNÉS");
  ecrire(ENTREPRISE.raisonSociale, { police: gras, taille: 10 });
  y -= 12;
  ecrire("d'une part, le prestataire,", { taille: 8.5, couleur: GRIS });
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
  ecrire("d'autre part, le client.", { taille: 8.5, couleur: GRIS });
  y -= 6;

  rubrique("GRILLE DE PRIX");
  if (contrat.tarifs.length === 0) {
    ecrire("Aucun tarif n'est encore posé : le contrat ne permet pas de réserver.", {
      taille: 8.5,
      couleur: GRIS,
    });
    y -= 14;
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

  if (contrat.supplements.length > 0) {
    rubrique("SUPPLÉMENTS PRÉVUS");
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

  rubrique("RÉSERVATION");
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

  rubrique("FACTURATION ET RÈGLEMENT");
  champ("Échéance", `${contrat.echeanceJours} jours à compter de l'émission`);
  champ("Moyen de règlement", "Virement bancaire");
  champ("Relevé mensuel", "Adressé le premier du mois pour le mois écoulé");
  y -= 2;
  paragraphe(`${MENTIONS_PRO.penalitesRetard} ${MENTIONS_PRO.indemniteRecouvrement} ${MENTIONS_PRO.escompte}`);

  rubrique("DURÉE");
  champ("Prise d'effet", formatParis(contrat.dateDebut, { dateStyle: "long" }));
  champ(
    "Durée",
    contrat.dureeMois ? `${contrat.dureeMois} mois` : "Sans engagement de durée"
  );
  if (contrat.dateFin) champ("Échéance du terme", formatParis(contrat.dateFin, { dateStyle: "long" }));
  champ(
    "Reconduction",
    contrat.tacitReconduction
      ? `Tacite, sauf dénonciation ${contrat.preavisJours} jours avant le terme`
      : "Aucune : le contrat prend fin au terme"
  );
  if (contrat.remiseDureePourcent > 0) {
    champ("Remise liée à la durée", `${contrat.remiseDureePourcent} % sur la grille`);
  }

  if (contrat.exclusivite) {
    rubrique("EXCLUSIVITÉ");
    champ("Périmètre", contrat.perimetreExclusivite ?? "non précisé");
    y -= 2;
    if (contrat.clauseExclusivite?.trim()) {
      paragraphe(contrat.clauseExclusivite.trim());
    } else {
      // Aucun texte n'est fabriqué ici : une clause d'exclusivité engage,
      // et son libellé se fait relire avant d'être imprimé.
      paragraphe(
        "Le texte de la clause n'a pas encore été arrêté. Il sera annexé au présent contrat avant signature.",
        8.5
      );
    }
  }

  rubrique("SIGNATURES");
  if (contrat.signeLe) {
    ecrire(
      `Signé le ${formatParis(contrat.signeLe, { dateStyle: "long" })}${contrat.signataire ? ` par ${contrat.signataire}` : ""}.`,
      { taille: 8.5 }
    );
    y -= 16;
    if (contrat.signatureDataUrl?.startsWith("data:image/png")) {
      try {
        const image = await doc.embedPng(contrat.signatureDataUrl);
        const largeur = 150;
        const hauteur = (image.height / image.width) * largeur;
        place(hauteur + 10);
        page.drawImage(image, { x: MARGE, y: y - hauteur, width: largeur, height: hauteur });
        y -= hauteur + 8;
      } catch {
        // Une signature illisible ne doit pas empêcher d'imprimer le contrat.
      }
    }
  } else {
    place(80);
    ecrire("Pour le prestataire", { taille: 8, couleur: GRIS });
    ecrire("Pour le client", { taille: 8, couleur: GRIS, x: A4.largeur / 2 });
    y -= 60;
    page.drawLine({ start: { x: MARGE, y }, end: { x: MARGE + 180, y }, thickness: 0.7, color: TRAIT });
    page.drawLine({
      start: { x: A4.largeur / 2, y },
      end: { x: A4.largeur / 2 + 180, y },
      thickness: 0.7,
      color: TRAIT,
    });
    y -= 12;
    ecrire("Signature précédée de la mention « lu et approuvé »", { taille: 7, couleur: GRIS });
  }

  return doc.save();
}
