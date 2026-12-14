/**
 * Le relevé mensuel d'un professionnel.
 *
 * Ce n'est PAS une facture : c'est le récapitulatif de celles du mois, pour
 * que le client et son comptable rapprochent d'un coup d'œil. Il ne porte
 * donc aucun numéro de la séquence comptable — un document numéroté qui
 * n'est pas une vente créerait un trou dans la suite des factures.
 */
import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";
import { bornesMois, libelleMois } from "@/lib/comptabilite";
import { db, sansDecimal } from "@/lib/db";
import { ENTREPRISE, adresseComplete } from "@/lib/entreprise";
import { formatParis, jourParis } from "@/lib/heure";
import { statutPaiement, ventilerLignes, LIBELLE_STATUT_PAIEMENT } from "@/lib/pro";
import { factureParId } from "@/lib/facturation";
import { genererFacturePdf } from "@/lib/facturePdf";

const A4 = { largeur: 595.28, hauteur: 841.89 };
const MARGE = 48;
const NOIR = rgb(0.1, 0.1, 0.12);
const GRIS = rgb(0.42, 0.42, 0.47);
const TRAIT = rgb(0.82, 0.82, 0.85);

const euros = (n: number) =>
  `${n.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;

export type LigneReleve = {
  rendezVousId: string;
  date: Date;
  immatriculation: string;
  modele: string | null;
  prestation: string;
  ht: number;
  ttc: number;
  numeroFacture: string | null;
  statut: string;
  resteDu: number;
  /** Ce qui a réellement été encaissé sur cette prestation. */
  encaisse: number;
};

export type Releve = {
  mois: string;
  libelle: string;
  raisonSociale: string;
  lignes: LigneReleve[];
  totalHt: number;
  totalTva: number;
  totalTtc: number;
  paye: number;
  resteDu: number;
};

/**
 * Le relevé d'une société pour un mois.
 *
 * Les prestations sont retenues sur leur date d'intervention, pas sur la
 * date d'émission de la facture : c'est le mois que le client reconnaît.
 */
export async function releveDuMois(entrepriseId: string, mois: string, tauxTva = 0.2): Promise<Releve | null> {
  const entreprise = await db.entreprise.findUnique({
    where: { id: entrepriseId },
    select: { raisonSociale: true },
  });
  if (!entreprise) return null;

  const { debut, fin } = bornesMois(mois);
  const lignesBrutes = await db.rendezVous.findMany({
    where: {
      entrepriseId,
      statut: { not: "ANNULE" },
      dateHeure: { gte: debut, lt: fin },
    },
    include: {
      vehicule: { select: { immatriculation: true, modele: true } },
      pack: { select: { nom: true } },
      paiements: { select: { montant: true } },
    },
    orderBy: { dateHeure: "asc" },
  });

  const maintenant = new Date();
  const lignes: LigneReleve[] = sansDecimal(lignesBrutes).map((r) => {
    const encaisse = r.paiements.reduce((s, p) => s + p.montant, 0);
    return {
      rendezVousId: r.id,
      date: r.dateHeure,
      immatriculation: r.vehicule.immatriculation ?? "",
      modele: r.vehicule.modele,
      prestation: r.pack.nom,
      ht: r.prixHt ?? 0,
      ttc: r.prixTotal,
      numeroFacture: r.numeroFacture,
      statut: r.numeroFacture
        ? LIBELLE_STATUT_PAIEMENT[statutPaiement(r.prixTotal, encaisse, r.dateEcheance, maintenant)]
        : "Pas encore facturé",
      resteDu: r.numeroFacture ? Math.round((r.prixTotal - encaisse) * 100) / 100 : 0,
      encaisse,
    };
  });

  const ventilation = ventilerLignes(
    lignes.map((l) => l.ht),
    tauxTva
  );
  const resteDu = Math.round(lignes.reduce((s, l) => s + l.resteDu, 0) * 100) / 100;

  return {
    mois,
    libelle: libelleMois(mois),
    raisonSociale: entreprise.raisonSociale,
    lignes,
    totalHt: ventilation.ht,
    totalTva: ventilation.tva,
    totalTtc: ventilation.ttc,
    /*
     * Ce qui est RÉELLEMENT rentré, et non le total moins le reste dû.
     *
     * La soustraction comptait comme payé un véhicule pas encore facturé :
     * il entre dans le total du mois, mais ne porte aucune dette, donc le
     * calcul l'annonçait réglé. Un mois à venir paraissait soldé.
     */
    paye: Math.round(lignes.reduce((somme, l) => somme + l.encaisse, 0) * 100) / 100,
    resteDu,
  };
}

/** Le relevé en PDF, aux couleurs de la maison. */
export async function genererRelevePdf(releve: Releve): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`Relevé ${releve.libelle} — ${releve.raisonSociale}`);
  doc.setProducer(ENTREPRISE.raisonSociale);
  const page = doc.addPage([A4.largeur, A4.hauteur]);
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

  ecrire(ENTREPRISE.raisonSociale, { taille: 15, police: gras });
  ecrire("RELEVÉ MENSUEL", { taille: 9, couleur: GRIS, droite: A4.largeur - MARGE });
  y -= 16;
  ecrire(releve.libelle, { taille: 13, police: gras, droite: A4.largeur - MARGE });
  y -= 14;
  ecrire(adresseComplete(), { taille: 8, couleur: GRIS });
  y -= 11;
  ecrire(`SIRET ${ENTREPRISE.siret} · TVA ${ENTREPRISE.tva}`, { taille: 8, couleur: GRIS });

  y -= 34;
  ecrire("CLIENT", { taille: 7.5, couleur: GRIS });
  y -= 14;
  ecrire(releve.raisonSociale, { police: gras, taille: 11 });
  y -= 13;
  ecrire(`${releve.lignes.length} véhicule${releve.lignes.length > 1 ? "s" : ""} traité${releve.lignes.length > 1 ? "s" : ""} sur la période`, {
    taille: 8.5,
    couleur: GRIS,
  });

  // Le détail, véhicule par véhicule.
  y -= 26;
  trait(0.9);
  y -= 13;
  const colHt = A4.largeur - MARGE - 150;
  const colTtc = A4.largeur - MARGE - 70;
  const colStatut = A4.largeur - MARGE;
  ecrire("DATE", { taille: 7.5, couleur: GRIS });
  ecrire("VÉHICULE / PRESTATION", { x: MARGE + 70, taille: 7.5, couleur: GRIS });
  ecrire("HT", { taille: 7.5, couleur: GRIS, droite: colHt });
  ecrire("TTC", { taille: 7.5, couleur: GRIS, droite: colTtc });
  ecrire("ÉTAT", { taille: 7.5, couleur: GRIS, droite: colStatut });
  y -= 8;
  trait();

  for (const ligne of releve.lignes) {
    y -= 15;
    ecrire(jourParis(ligne.date).slice(8) + "/" + jourParis(ligne.date).slice(5, 7), { taille: 8.5 });
    ecrire(
      `${ligne.immatriculation}${ligne.modele ? ` · ${ligne.modele}` : ""} — ${ligne.prestation}`.slice(0, 58),
      { x: MARGE + 70, taille: 8.5 }
    );
    ecrire(euros(ligne.ht), { taille: 8.5, droite: colHt });
    ecrire(euros(ligne.ttc), { taille: 8.5, droite: colTtc });
    ecrire(ligne.statut, { taille: 7.5, couleur: GRIS, droite: colStatut });
    y -= 5;
    trait(0.3);
  }

  y -= 24;
  const totaux: [string, string, boolean][] = [
    ["Total HT", euros(releve.totalHt), false],
    ["TVA", euros(releve.totalTva), false],
    ["Total TTC", euros(releve.totalTtc), true],
    ["Déjà réglé", euros(releve.paye), false],
    ["Reste à payer", euros(releve.resteDu), releve.resteDu > 0],
  ];
  for (const [libelle, montant, fort] of totaux) {
    ecrire(libelle, { droite: colTtc - 20, couleur: fort ? NOIR : GRIS, police: fort ? gras : normal });
    ecrire(montant, { droite: colStatut, police: fort ? gras : normal });
    y -= 15;
  }

  y -= 10;
  trait();
  y -= 14;
  for (const mention of [
    "Ce relevé récapitule les factures de la période. Il ne les remplace pas et ne vaut pas facture.",
    `Édité le ${formatParis(new Date(), { dateStyle: "long" })}.`,
  ]) {
    ecrire(mention, { taille: 7.5, couleur: GRIS });
    y -= 10;
  }

  return doc.save();
}

/**
 * Toutes les factures du mois en un seul PDF.
 *
 * Plutôt qu'une archive à décompresser : un document unique s'ouvre
 * partout, s'imprime d'un geste et se transmet au comptable tel quel.
 */
export async function dossierFacturesDuMois(releve: Releve): Promise<Uint8Array | null> {
  const numerotees = releve.lignes.filter((l) => l.numeroFacture);
  if (numerotees.length === 0) return null;

  const doc = await PDFDocument.create();
  doc.setTitle(`Factures ${releve.libelle} — ${releve.raisonSociale}`);
  for (const ligne of numerotees) {
    const facture = await factureParId(ligne.rendezVousId);
    if (!facture) continue;
    const octets = await genererFacturePdf(facture);
    const source = await PDFDocument.load(octets);
    const pages = await doc.copyPages(source, source.getPageIndices());
    for (const p of pages) doc.addPage(p);
  }
  return doc.getPageCount() > 0 ? doc.save() : null;
}

/** Le relevé en CSV, pour qui veut le reprendre dans un tableur. */
export function releveCsv(releve: Releve): string {
  const lignes = [
    ["Date", "Immatriculation", "Modèle", "Prestation", "HT", "TTC", "Facture", "État", "Reste dû"],
    ...releve.lignes.map((l) => [
      jourParis(l.date),
      l.immatriculation,
      l.modele ?? "",
      l.prestation,
      l.ht.toFixed(2),
      l.ttc.toFixed(2),
      l.numeroFacture ?? "",
      l.statut,
      l.resteDu.toFixed(2),
    ]),
    [],
    ["Total HT", "", "", "", releve.totalHt.toFixed(2)],
    ["Total TVA", "", "", "", releve.totalTva.toFixed(2)],
    ["Total TTC", "", "", "", releve.totalTtc.toFixed(2)],
    ["Reste à payer", "", "", "", releve.resteDu.toFixed(2)],
  ];
  // Point-virgule et BOM : c'est ce qu'Excel francophone ouvre sans
  // réglage, et un export qu'il faut reparamétrer ne sert personne.
  return (
    "﻿" +
    lignes
      .map((colonnes) => colonnes.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(";"))
      .join("\r\n")
  );
}
