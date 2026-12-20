import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { db, sansDecimal } from "@/lib/db";
import { ENTREPRISE } from "@/lib/entreprise";
import { factureParId } from "@/lib/facturation";
import { genererFacturePdf } from "@/lib/facturePdf";
import { FACTURE_PAR_XD } from "@/lib/reseau";
import { lirePieceComptable } from "@/lib/photos";
import { dateParis, formatParis, jourParis } from "@/lib/heure";

/**
 * Dossier comptable mensuel.
 *
 * Transmettre un mois au comptable demandait de télécharger les factures
 * une par une. Elles sont ici rassemblées dans un PDF unique, précédé d'un
 * récapitulatif : le comptable sait d'emblée combien de pièces il tient et
 * pour quel total, sans avoir à additionner lui-même.
 *
 * Les factures clients se reconstruisent depuis les rendez-vous ; les
 * factures fournisseurs sont les fichiers déposés.
 */

export const CATEGORIES_FOURNISSEUR = [
  "PRODUITS",
  "MATERIEL",
  "CARBURANT",
  "ASSURANCE",
  "LOYER",
  "AUTRE",
] as const;
export type CategorieFournisseur = (typeof CATEGORIES_FOURNISSEUR)[number];

export const LIBELLE_CATEGORIE: Record<CategorieFournisseur, string> = {
  PRODUITS: "Produits",
  MATERIEL: "Matériel",
  CARBURANT: "Carburant",
  ASSURANCE: "Assurance",
  LOYER: "Loyer",
  AUTRE: "Autre",
};

export type Perimetre = "CLIENTS" | "FOURNISSEURS" | "TOUT";

/** Bornes du mois AAAA-MM, en heure de Paris. */
export function bornesMois(mois: string) {
  const [annee, m] = mois.split("-").map(Number);
  const debut = dateParis(`${mois}-01`);
  const moisSuivant = m === 12 ? `${annee + 1}-01-01` : `${annee}-${String(m + 1).padStart(2, "0")}-01`;
  return { debut, fin: dateParis(moisSuivant) };
}

/** Mois proposés : ceux qui portent au moins une pièce, plus le mois courant. */
export async function moisDisponibles(): Promise<string[]> {
  const [factures, fournisseurs] = await Promise.all([
    db.rendezVous.findMany({
      where: { numeroFacture: { not: null }, paiementConfirmeAt: { not: null }, ...FACTURE_PAR_XD },
      select: { paiementConfirmeAt: true },
    }),
    db.factureFournisseur.findMany({ select: { date: true } }),
  ]);
  const mois = new Set<string>();
  // Mois de Paris, pas UTC : une clôture du 1er à 00h30 appartient au
  // mois qui commence, pas à celui qui finit.
  for (const f of factures) if (f.paiementConfirmeAt) mois.add(jourParis(f.paiementConfirmeAt).slice(0, 7));
  for (const f of fournisseurs) mois.add(f.date.toISOString().slice(0, 7));
  mois.add(new Date().toISOString().slice(0, 7));
  return [...mois].sort().reverse();
}

export type ContenuMois = {
  mois: string;
  clients: {
    id: string;
    numeroFacture: string;
    date: Date;
    client: string;
    montantTtc: number;
  }[];
  fournisseurs: {
    id: string;
    fournisseur: string;
    reference: string | null;
    date: Date;
    montantTtc: number;
    categorie: string;
    nomFichier: string;
  }[];
  totalClients: number;
  totalFournisseurs: number;
};

/**
 * Pièces d'un mois, triées par date.
 *
 * Une facture est rattachée au mois de sa CLÔTURE et non du rendez-vous :
 * c'est la date d'émission qui fait foi en comptabilité, et c'est elle qui
 * figure sur le document.
 */
export async function contenuDuMois(mois: string): Promise<ContenuMois> {
  const { debut, fin } = bornesMois(mois);

  const [rdvs, fournisseurs] = await Promise.all([
    db.rendezVous.findMany({
      where: {
        numeroFacture: { not: null },
        paiementConfirmeAt: { gte: debut, lt: fin },
        ...FACTURE_PAR_XD,
      },
      include: { client: { select: { prenom: true, nom: true } } },
      orderBy: { paiementConfirmeAt: "asc" },
    }),
    db.factureFournisseur.findMany({
      where: { date: { gte: debut, lt: fin } },
      orderBy: { date: "asc" },
    }),
  ]);

  const clients = rdvs.map((r) => ({
    id: r.id,
    numeroFacture: r.numeroFacture!,
    date: r.paiementConfirmeAt!,
    client: `${r.client.prenom} ${r.client.nom}`,
    montantTtc: r.prixTotal.toNumber(),
  }));
  const pieces = sansDecimal(fournisseurs).map((f) => ({
    id: f.id,
    fournisseur: f.fournisseur,
    reference: f.reference,
    date: f.date,
    montantTtc: f.montantTtc,
    categorie: f.categorie,
    nomFichier: f.nomFichier,
  }));

  const arrondi = (n: number) => Math.round(n * 100) / 100;
  return {
    mois,
    clients,
    fournisseurs: pieces,
    totalClients: arrondi(clients.reduce((t, c) => t + c.montantTtc, 0)),
    totalFournisseurs: arrondi(pieces.reduce((t, f) => t + f.montantTtc, 0)),
  };
}

const euros = (n: number) =>
  `${n.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} EUR`;

/** Libellé « décembre 2026 ». */
export function libelleMois(mois: string) {
  return formatParis(dateParis(`${mois}-01`, "12:00"), { month: "long", year: "numeric" });
}

/**
 * Page de garde : ce que le comptable lit en premier.
 *
 * Elle liste chaque pièce avec son numéro d'origine et son montant, et
 * porte les totaux. Sans elle, il additionne lui-même une centaine de
 * pages — et c'est là que les écarts naissent.
 */
async function pageRecapitulative(doc: PDFDocument, contenu: ContenuMois, perimetre: Perimetre) {
  const normal = await doc.embedFont(StandardFonts.Helvetica);
  const gras = await doc.embedFont(StandardFonts.HelveticaBold);
  const gris = rgb(0.42, 0.42, 0.47);
  const noir = rgb(0.05, 0.05, 0.07);

  let page = doc.addPage([595.28, 841.89]);
  let y = 790;
  const marge = 48;

  const ecrire = (
    texte: string,
    options: { x?: number; taille?: number; police?: typeof normal; couleur?: typeof noir; droite?: number } = {}
  ) => {
    const police = options.police ?? normal;
    const taille = options.taille ?? 10;
    const x =
      options.droite != null ? options.droite - police.widthOfTextAtSize(texte, taille) : options.x ?? marge;
    page.drawText(texte, { x, y, size: taille, font: police, color: options.couleur ?? noir });
  };

  const ligneSuivante = (pas = 16) => {
    y -= pas;
    if (y < 60) {
      page = doc.addPage([595.28, 841.89]);
      y = 790;
    }
  };

  ecrire(ENTREPRISE.raisonSociale, { taille: 16, police: gras });
  ecrire("DOSSIER COMPTABLE", { taille: 11, police: gras, droite: 595.28 - marge });
  ligneSuivante(20);
  ecrire(`SIREN ${ENTREPRISE.siren} · TVA ${ENTREPRISE.tva}`, { taille: 9, couleur: gris });
  ecrire(libelleMois(contenu.mois).toUpperCase(), { taille: 13, police: gras, droite: 595.28 - marge });
  ligneSuivante(14);
  ecrire(`Édité le ${formatParis(new Date(), { dateStyle: "long" })}`, { taille: 9, couleur: gris });
  ligneSuivante(30);

  const section = (titre: string, nb: number, total: number) => {
    ecrire(titre, { taille: 11, police: gras });
    ecrire(`${nb} pièce${nb > 1 ? "s" : ""} · ${euros(total)}`, { taille: 11, police: gras, droite: 595.28 - marge });
    ligneSuivante(18);
  };

  if (perimetre !== "FOURNISSEURS") {
    section("FACTURES CLIENTS", contenu.clients.length, contenu.totalClients);
    for (const f of contenu.clients) {
      ecrire(f.numeroFacture, { taille: 9 });
      ecrire(formatParis(f.date, { dateStyle: "short" }), { taille: 9, x: 185, couleur: gris });
      ecrire(f.client, { taille: 9, x: 255, couleur: gris });
      ecrire(euros(f.montantTtc), { taille: 9, droite: 595.28 - marge });
      ligneSuivante(13);
    }
    if (contenu.clients.length === 0) {
      ecrire("Aucune facture client sur ce mois.", { taille: 9, couleur: gris });
      ligneSuivante(13);
    }
    ligneSuivante(14);
  }

  if (perimetre !== "CLIENTS") {
    section("FACTURES FOURNISSEURS", contenu.fournisseurs.length, contenu.totalFournisseurs);
    for (const f of contenu.fournisseurs) {
      ecrire(f.reference || "sans référence", { taille: 9 });
      ecrire(formatParis(f.date, { dateStyle: "short" }), { taille: 9, x: 185, couleur: gris });
      ecrire(`${f.fournisseur} · ${LIBELLE_CATEGORIE[f.categorie as CategorieFournisseur] ?? f.categorie}`, {
        taille: 9,
        x: 255,
        couleur: gris,
      });
      ecrire(euros(f.montantTtc), { taille: 9, droite: 595.28 - marge });
      ligneSuivante(13);
    }
    if (contenu.fournisseurs.length === 0) {
      ecrire("Aucune facture fournisseur sur ce mois.", { taille: 9, couleur: gris });
      ligneSuivante(13);
    }
  }

  if (perimetre === "TOUT") {
    ligneSuivante(16);
    ecrire("SOLDE DU MOIS", { taille: 11, police: gras });
    ecrire(euros(contenu.totalClients - contenu.totalFournisseurs), {
      taille: 11,
      police: gras,
      droite: 595.28 - marge,
    });
  }
}

export type ResultatExport = {
  pdf: Uint8Array;
  nbClients: number;
  nbFournisseurs: number;
  /** Pièces que le stockage n'a pas rendues : signalées, jamais tues. */
  manquantes: string[];
};

/**
 * Assemble le dossier du mois en un seul PDF.
 *
 * Chaque pièce n'apparaît qu'une fois : la liste vient d'une requête par
 * identifiant, il n'y a pas de doublon possible. Regénérer un mois produit
 * simplement un dossier à jour.
 */
export async function genererDossierMensuel(
  mois: string,
  perimetre: Perimetre
): Promise<ResultatExport> {
  const contenu = await contenuDuMois(mois);
  const doc = await PDFDocument.create();
  doc.setTitle(`Dossier comptable ${libelleMois(mois)} — ${ENTREPRISE.raisonSociale}`);

  await pageRecapitulative(doc, contenu, perimetre);
  const manquantes: string[] = [];

  if (perimetre !== "FOURNISSEURS") {
    for (const ligne of contenu.clients) {
      const facture = await factureParId(ligne.id);
      if (!facture) {
        manquantes.push(ligne.numeroFacture);
        continue;
      }
      const octets = await genererFacturePdf(facture);
      const source = await PDFDocument.load(octets);
      const pages = await doc.copyPages(source, source.getPageIndices());
      for (const page of pages) doc.addPage(page);
    }
  }

  if (perimetre !== "CLIENTS") {
    for (const piece of contenu.fournisseurs) {
      const octets = await lirePieceComptable(
        (await db.factureFournisseur.findUniqueOrThrow({ where: { id: piece.id }, select: { chemin: true } })).chemin
      );
      if (!octets) {
        manquantes.push(piece.reference || piece.fournisseur);
        continue;
      }
      try {
        if (piece.nomFichier.toLowerCase().endsWith(".pdf")) {
          const source = await PDFDocument.load(octets);
          const pages = await doc.copyPages(source, source.getPageIndices());
          for (const page of pages) doc.addPage(page);
        } else {
          // Photo d'un ticket : posée sur une page A4, à l'échelle.
          const image = piece.nomFichier.toLowerCase().endsWith(".png")
            ? await doc.embedPng(octets)
            : await doc.embedJpg(octets);
          const page = doc.addPage([595.28, 841.89]);
          const echelle = Math.min((595.28 - 60) / image.width, (841.89 - 60) / image.height, 1);
          page.drawImage(image, {
            x: (595.28 - image.width * echelle) / 2,
            y: (841.89 - image.height * echelle) / 2,
            width: image.width * echelle,
            height: image.height * echelle,
          });
        }
      } catch {
        // Un fichier illisible ne fait pas échouer tout le dossier.
        manquantes.push(piece.reference || piece.fournisseur);
      }
    }
  }

  return {
    pdf: await doc.save(),
    nbClients: perimetre === "FOURNISSEURS" ? 0 : contenu.clients.length,
    nbFournisseurs: perimetre === "CLIENTS" ? 0 : contenu.fournisseurs.length,
    manquantes,
  };
}

/** Nom de fichier transmis au comptable. */
export function nomDossier(mois: string, perimetre: Perimetre) {
  const suffixe = perimetre === "CLIENTS" ? "clients" : perimetre === "FOURNISSEURS" ? "fournisseurs" : "complet";
  return `Comptabilite-${mois}-${suffixe}.pdf`;
}

/** Exports déjà transmis, du plus récent au plus ancien. */
export async function historiqueExports(limite = 50) {
  return sansDecimal(
    await db.exportComptable.findMany({ orderBy: { createdAt: "desc" }, take: limite })
  );
}
