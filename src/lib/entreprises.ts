/**
 * Administration des espaces professionnels : créer une société, poser son
 * contrat, inviter ses utilisateurs, suivre ce qu'elle doit.
 *
 * Réservé à la direction. Le pendant côté client est src/lib/espacePro.ts,
 * qui ne lit jamais que la société de la session.
 */
import { createHash, randomBytes } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { db, sansDecimal, type Tx } from "@/lib/db";
import { hashMotDePasse } from "@/lib/auth";
import { clausesEnTexte, redigerClauses } from "@/lib/clausesContrat";
import { ENTREPRISE } from "@/lib/entreprise";
import type { RoleUtilisateur } from "@/lib/types";
import {
  finDEngagement,
  normaliserSiret,
  siretValide,
  statutPaiement,
  type StatutContrat,
  type StatutEntreprise,
} from "@/lib/pro";

/** Une invitation vaut sept jours, comme le demande le cahier des charges. */
export const DUREE_INVITATION_JOURS = 7;

// --- Lectures --------------------------------------------------------------

const INCLUDE_ENTREPRISE = {
  client: { include: { adresses: true, vehicules: true } },
  contrats: {
    include: { tarifs: { include: { pack: true } }, supplements: true },
    orderBy: { version: "desc" },
  },
  utilisateurs: { select: { id: true, email: true, nom: true, role: true, actif: true, createdAt: true } },
  _count: { select: { rendezVous: true } },
} satisfies Prisma.EntrepriseInclude;

export async function entrepriseComplete(id: string) {
  const ligne = await db.entreprise.findUnique({ where: { id }, include: INCLUDE_ENTREPRISE });
  return ligne ? sansDecimal(ligne) : null;
}

export type EntrepriseComplete = NonNullable<Awaited<ReturnType<typeof entrepriseComplete>>>;

export async function listerEntreprises(options: { archivees?: boolean } = {}) {
  const lignes = await db.entreprise.findMany({
    where: { archiveeLe: options.archivees ? { not: null } : null },
    include: {
      contrats: { orderBy: { version: "desc" }, take: 1 },
      _count: { select: { rendezVous: true, utilisateurs: true } },
    },
    orderBy: [{ statut: "asc" }, { raisonSociale: "asc" }],
  });
  return sansDecimal(lignes);
}

export type EntrepriseListee = Awaited<ReturnType<typeof listerEntreprises>>[number];

/**
 * Les totaux B2B du mois : combien de véhicules, combien facturé, combien
 * reste dû, combien est en retard.
 *
 * Les espaces de démonstration en sont exclus — ils gonfleraient un chiffre
 * d'affaires qui n'existe pas.
 */
export async function totauxB2B(debutDuMois: Date) {
  const duMois = await db.rendezVous.findMany({
    where: {
      entreprise: { is: { demo: false } },
      statut: { not: "ANNULE" },
      dateHeure: { gte: debutDuMois },
    },
    select: { prixTotal: true, prixHt: true },
  });
  const factures = await db.rendezVous.findMany({
    where: { entreprise: { is: { demo: false } }, numeroFacture: { not: null } },
    select: { prixTotal: true, dateEcheance: true, paiements: { select: { montant: true } } },
  });

  const maintenant = new Date();
  let resteDu = 0;
  let enRetard = 0;
  for (const facture of factures) {
    const total = facture.prixTotal.toNumber();
    const encaisse = facture.paiements.reduce((somme, p) => somme + p.montant.toNumber(), 0);
    const reste = Math.round((total - encaisse) * 100) / 100;
    if (reste <= 0) continue;
    resteDu += reste;
    if (statutPaiement(total, encaisse, facture.dateEcheance, maintenant) === "EN_RETARD") enRetard += reste;
  }

  const arrondi = (valeur: number) => Math.round(valeur * 100) / 100;
  return {
    vehicules: duMois.length,
    ht: arrondi(duMois.reduce((s, r) => s + (r.prixHt?.toNumber() ?? 0), 0)),
    ttc: arrondi(duMois.reduce((s, r) => s + r.prixTotal.toNumber(), 0)),
    resteDu: arrondi(resteDu),
    enRetard: arrondi(enRetard),
    actifs: await db.entreprise.count({ where: { statut: "ACTIVE", demo: false } }),
    enAttente: await db.entreprise.count({ where: { statut: "EN_ATTENTE" } }),
  };
}

/** Les contrats qui arrivent à échéance dans les N jours. */
export async function contratsAEcheance(jours = 60) {
  const limite = new Date(Date.now() + jours * 86400000);
  const lignes = await db.contrat.findMany({
    where: { statut: { in: ["ACTIF", "EN_TEST"] }, dateFin: { not: null, lte: limite } },
    include: { entreprise: { select: { id: true, raisonSociale: true } } },
    orderBy: { dateFin: "asc" },
  });
  return sansDecimal(lignes);
}

// --- Création d'une société ------------------------------------------------

export type DonneesEntreprise = {
  siret: string;
  raisonSociale: string;
  siren?: string | null;
  formeJuridique?: string | null;
  codeNaf?: string | null;
  libelleNaf?: string | null;
  adresseSiege?: string | null;
  codePostalSiege?: string | null;
  villeSiege?: string | null;
  tvaIntra?: string | null;
  logoUrl?: string | null;
  emailFacturation?: string | null;
  telephone?: string | null;
  /** Nom et prénom du responsable, pour la fiche client qui porte la société. */
  responsable?: string | null;
  demo?: boolean;
  demande?: string | null;
  statut?: StatutEntreprise;
};

export type Resultat<T> = { ok: true; valeur: T } | { ok: false; erreur: string };

/**
 * Crée la société et la fiche client qui lui sert de support.
 *
 * Les deux naissent ensemble, dans la même transaction : une société sans
 * fiche client ne pourrait ni avoir de site d'intervention, ni de véhicule,
 * ni de rendez-vous.
 */
export async function creerEntreprise(
  donnees: DonneesEntreprise,
  acteur: string
): Promise<Resultat<{ id: string; reouverte: boolean }>> {
  const siret = normaliserSiret(donnees.siret);
  if (!siretValide(siret)) return { ok: false, erreur: "Le SIRET doit comporter 14 chiffres." };
  const raisonSociale = donnees.raisonSociale.trim();
  if (raisonSociale.length < 2) return { ok: false, erreur: "Indiquez la raison sociale." };

  const existante = await db.entreprise.findUnique({
    where: { siret },
    select: { id: true, archiveeLe: true },
  });
  if (existante && !existante.archiveeLe) return { ok: false, erreur: "Une société porte déjà ce SIRET." };
  // Une société retirée qui revient est la même personne morale. Lui créer
  // une seconde fiche sous le même SIRET couperait son historique en deux ;
  // on rouvre la sienne, et elle repart en attente de validation.
  if (existante) return rouvrirEntreprise(existante.id, donnees, acteur);

  const entreprise = await db.$transaction(async (tx) => {
    const client = await tx.client.create({
      data: {
        prenom: donnees.responsable?.trim() || "Contact",
        nom: raisonSociale,
        telephone: donnees.telephone?.trim() || "",
        email: donnees.emailFacturation?.trim() || null,
      },
    });
    return tx.entreprise.create({
      data: {
        clientId: client.id,
        siret,
        siren: donnees.siren?.trim() || siret.slice(0, 9),
        raisonSociale,
        formeJuridique: donnees.formeJuridique?.trim() || null,
        codeNaf: donnees.codeNaf?.trim() || null,
        libelleNaf: donnees.libelleNaf?.trim() || null,
        adresseSiege: donnees.adresseSiege?.trim() || null,
        codePostalSiege: donnees.codePostalSiege?.trim() || null,
        villeSiege: donnees.villeSiege?.trim() || null,
        tvaIntra: donnees.tvaIntra?.trim() || null,
        logoUrl: donnees.logoUrl?.trim() || null,
        emailFacturation: donnees.emailFacturation?.trim() || null,
        telephone: donnees.telephone?.trim() || null,
        demo: donnees.demo ?? false,
        demande: donnees.demande?.trim() || null,
        statut: donnees.statut ?? "EN_ATTENTE",
        creePar: acteur,
      },
      select: { id: true },
    });
  });
  return { ok: true, valeur: { id: entreprise.id, reouverte: false } };
}

/**
 * Rouvre la fiche d'une société retirée qui redemande un espace.
 *
 * Tout ce qu'elle avait lui reste : ses rendez-vous, ses factures, ses
 * contrats passés. Ce que la réouverture remet à zéro, c'est son statut —
 * elle redevient une demande en attente, que la direction accepte ou non,
 * exactement comme la première fois.
 */
async function rouvrirEntreprise(
  entrepriseId: string,
  donnees: DonneesEntreprise,
  acteur: string
): Promise<Resultat<{ id: string; reouverte: boolean }>> {
  await db.entreprise.update({
    where: { id: entrepriseId },
    data: {
      archiveeLe: null,
      archiveePar: null,
      statut: donnees.statut ?? "EN_ATTENTE",
      raisonSociale: donnees.raisonSociale.trim(),
      emailFacturation: donnees.emailFacturation?.trim() || undefined,
      telephone: donnees.telephone?.trim() || undefined,
      demande: donnees.demande?.trim() || null,
      creePar: acteur,
    },
  });
  return { ok: true, valeur: { id: entrepriseId, reouverte: true } };
}

/** Ajoute un site d'intervention à une société. */
export async function ajouterSite(
  entrepriseId: string,
  site: DonneesSite
): Promise<Resultat<{ id: string }>> {
  const entreprise = await db.entreprise.findUnique({ where: { id: entrepriseId }, select: { clientId: true } });
  if (!entreprise) return { ok: false, erreur: "Société inconnue." };
  if (!site.adresse.trim() || !site.ville.trim()) return { ok: false, erreur: "Adresse et ville sont requises." };
  const ligne = await db.adresse.create({
    data: {
      clientId: entreprise.clientId,
      libelle: site.libelle?.trim() || null,
      adresse: site.adresse.trim(),
      ville: site.ville.trim(),
      codePostal: site.codePostal?.trim() || null,
      contactSurPlace: site.contactSurPlace?.trim() || null,
      instructions: site.instructions?.trim() || null,
    },
    select: { id: true },
  });
  return { ok: true, valeur: ligne };
}

// --- Contrat ---------------------------------------------------------------

export type DonneesContrat = {
  dateDebut: string; // AAAA-MM-JJ
  dureeMois: number | null;
  tacitReconduction: boolean;
  preavisJours: number;
  exclusivite: boolean;
  perimetreExclusivite?: string | null;
  clauseExclusivite?: string | null;
  remiseDureePourcent: number;
  finTest?: string | null;
  modeValidation: "AUTOMATIQUE" | "MANUELLE";
  delaiMinHeures: number;
  horizonJours: number;
  annulationGratuiteHeures: number;
  annulationPourcent: number;
  releveMensuel: boolean;
  echeanceJours: number;
  tauxTva: number;
  volumeMensuel: number | null;
  tamponTrajetMinutes: number;
  /// Durées des clauses de protection. Absentes, les valeurs d'usage.
  confidentialiteMois?: number;
  nonSollicitationMois?: number;
  penaliteForfaitaire?: number | null;
  statut: StatutContrat;
};

/**
 * Crée une nouvelle version du contrat.
 *
 * Jamais une modification en place : l'ancienne version reste lisible, et
 * les rendez-vous déjà pris continuent de pointer dessus — donc de porter
 * le prix auquel ils ont été acceptés. La grille de la version précédente
 * est recopiée pour que la direction parte de quelque chose.
 */
export async function creerVersionContrat(
  entrepriseId: string,
  donnees: DonneesContrat,
  acteur: string
): Promise<Resultat<{ id: string; version: number }>> {
  const debut = new Date(`${donnees.dateDebut}T00:00:00.000Z`);
  if (Number.isNaN(debut.getTime())) return { ok: false, erreur: "Date de début invalide." };
  if (donnees.tauxTva < 0 || donnees.tauxTva > 1) return { ok: false, erreur: "Taux de TVA invalide." };

  const confidentialiteMois = donnees.confidentialiteMois ?? 24;
  const nonSollicitationMois = donnees.nonSollicitationMois ?? 12;

  const entreprise = await db.entreprise.findUnique({
    where: { id: entrepriseId },
    select: { raisonSociale: true },
  });
  if (!entreprise) return { ok: false, erreur: "Société inconnue." };

  const precedent = await db.contrat.findFirst({
    where: { entrepriseId },
    include: { tarifs: true, supplements: true },
    orderBy: { version: "desc" },
  });

  const contrat = await db.$transaction(async (tx) => {
    const cree = await tx.contrat.create({
      data: {
        entrepriseId,
        version: (precedent?.version ?? 0) + 1,
        dateDebut: debut,
        dateFin: finDEngagement(debut, donnees.dureeMois),
        dureeMois: donnees.dureeMois,
        tacitReconduction: donnees.tacitReconduction,
        preavisJours: donnees.preavisJours,
        // Sans engagement, pas d'exclusivité : on ne peut pas exiger
        // l'exclusivité de quelqu'un qui peut partir demain.
        exclusivite: donnees.dureeMois ? donnees.exclusivite : false,
        perimetreExclusivite: donnees.perimetreExclusivite?.trim() || null,
        clauseExclusivite: donnees.clauseExclusivite?.trim() || null,
        remiseDureePourcent: donnees.remiseDureePourcent,
        finTest: donnees.finTest ? new Date(`${donnees.finTest}T00:00:00.000Z`) : null,
        modeValidation: donnees.modeValidation,
        delaiMinHeures: donnees.delaiMinHeures,
        horizonJours: donnees.horizonJours,
        annulationGratuiteHeures: donnees.annulationGratuiteHeures,
        annulationPourcent: donnees.annulationPourcent,
        releveMensuel: donnees.releveMensuel,
        echeanceJours: donnees.echeanceJours,
        tauxTva: donnees.tauxTva,
        volumeMensuel: donnees.volumeMensuel,
        confidentialiteMois: confidentialiteMois,
        nonSollicitationMois: nonSollicitationMois,
        penaliteForfaitaire: donnees.penaliteForfaitaire ?? null,
        // Le texte des clauses se fige ici, à l'établissement. Retoucher
        // le modèle plus tard ne réécrira donc pas ce contrat-ci.
        clausesJuridiques: clausesEnTexte(
          redigerClauses({
            prestataire: ENTREPRISE.raisonSociale,
            client: entreprise.raisonSociale,
            exclusivite: donnees.dureeMois ? donnees.exclusivite : false,
            perimetreExclusivite: donnees.perimetreExclusivite,
            clauseExclusivite: donnees.clauseExclusivite,
            dureeMois: donnees.dureeMois,
            preavisJours: donnees.preavisJours,
            confidentialiteMois,
            nonSollicitationMois,
            penaliteForfaitaire: donnees.penaliteForfaitaire ?? null,
            echeanceJours: donnees.echeanceJours,
          })
        ),
        tamponTrajetMinutes: donnees.tamponTrajetMinutes,
        statut: donnees.statut,
        creePar: acteur,
      },
      select: { id: true, version: true },
    });

    if (precedent) {
      for (const tarif of precedent.tarifs) {
        await tx.tarifContrat.create({
          data: {
            contratId: cree.id,
            packId: tarif.packId,
            categorie: tarif.categorie,
            prixHt: tarif.prixHt,
            dureeMinutes: tarif.dureeMinutes,
            actif: tarif.actif,
          },
        });
      }
      for (const supplement of precedent.supplements) {
        await tx.supplementContrat.create({
          data: {
            contratId: cree.id,
            libelle: supplement.libelle,
            prixHt: supplement.prixHt,
            actif: supplement.actif,
          },
        });
      }
      // Un seul contrat ouvre des droits à la fois : l'ancien se ferme.
      if (donnees.statut === "ACTIF" || donnees.statut === "EN_TEST") {
        await tx.contrat.updateMany({
          where: { entrepriseId, id: { not: cree.id }, statut: { in: ["ACTIF", "EN_TEST"] } },
          data: { statut: "TERMINE" },
        });
      }
    }
    return cree;
  });
  return { ok: true, valeur: contrat };
}

/** Change le statut d'un contrat sans en créer une version. */
export async function changerStatutContrat(contratId: string, statut: StatutContrat) {
  await db.contrat.update({ where: { id: contratId }, data: { statut } });
}

/**
 * Remplace la grille de prix d'un contrat.
 *
 * Remplacement complet et non fusion : la grille affichée au client est
 * exactement celle qui a été validée, sans ligne oubliée d'une version
 * antérieure.
 */
export async function remplacerGrille(
  contratId: string,
  lignes: { packId: string; categorie: string | null; prixHt: number; dureeMinutes: number }[]
): Promise<Resultat<{ lignes: number }>> {
  for (const ligne of lignes) {
    if (!(ligne.prixHt >= 0)) return { ok: false, erreur: "Un prix HT doit être positif." };
    if (!(ligne.dureeMinutes > 0)) return { ok: false, erreur: "Une durée doit être positive." };
  }
  await db.$transaction(async (tx) => {
    await tx.tarifContrat.deleteMany({ where: { contratId } });
    for (const ligne of lignes) {
      await tx.tarifContrat.create({
        data: {
          contratId,
          packId: ligne.packId,
          categorie: (ligne.categorie as Prisma.TarifContratCreateInput["categorie"]) ?? null,
          prixHt: ligne.prixHt,
          dureeMinutes: ligne.dureeMinutes,
        },
      });
    }
  });
  return { ok: true, valeur: { lignes: lignes.length } };
}

export async function remplacerSupplements(
  contratId: string,
  lignes: { libelle: string; prixHt: number }[]
): Promise<Resultat<{ lignes: number }>> {
  await db.$transaction(async (tx) => {
    await tx.supplementContrat.deleteMany({ where: { contratId } });
    for (const ligne of lignes) {
      if (!ligne.libelle.trim()) continue;
      await tx.supplementContrat.create({
        data: { contratId, libelle: ligne.libelle.trim(), prixHt: ligne.prixHt },
      });
    }
  });
  return { ok: true, valeur: { lignes: lignes.length } };
}

/** Signature électronique du contrat par le responsable de la société. */
export async function signerContrat(
  contratId: string,
  signataire: string,
  signatureDataUrl: string
): Promise<Resultat<{ id: string }>> {
  if (!signatureDataUrl.startsWith("data:image/")) return { ok: false, erreur: "Signature illisible." };
  if (signataire.trim().length < 3) return { ok: false, erreur: "Indiquez votre nom." };
  const contrat = await db.contrat.update({
    where: { id: contratId },
    data: {
      signataire: signataire.trim(),
      signatureDataUrl,
      signeLe: new Date(),
      // Signer un contrat envoyé l'active ; une période de test se
      // transforme par un avenant, pas par une signature.
      statut: "ACTIF",
    },
    select: { id: true },
  });
  return { ok: true, valeur: contrat };
}

/**
 * La contresignature de X Detailing.
 *
 * Le contrat devient actif dès que le client a signé — la réservation ne
 * doit pas attendre notre plume. La contresignature, elle, achève le
 * document : c'est elle qui fait qu'un exemplaire signé des deux côtés
 * existe, et le PDF le dit tant qu'elle manque.
 */
export async function contresignerContrat(
  contratId: string,
  signataire: string,
  signatureDataUrl: string
): Promise<Resultat<{ id: string; complet: boolean; entrepriseId: string }>> {
  if (!signatureDataUrl.startsWith("data:image/")) return { ok: false, erreur: "Signature illisible." };
  if (signataire.trim().length < 3) return { ok: false, erreur: "Indiquez votre nom." };
  const contrat = await db.contrat.update({
    where: { id: contratId },
    data: {
      contresignataire: signataire.trim(),
      contresignatureDataUrl: signatureDataUrl,
      contresigneLe: new Date(),
    },
    select: { id: true, signeLe: true, entrepriseId: true },
  });
  return { ok: true, valeur: { id: contrat.id, complet: contrat.signeLe != null, entrepriseId: contrat.entrepriseId } };
}

// --- Sites d'intervention --------------------------------------------------

export type DonneesSite = {
  libelle?: string | null;
  adresse: string;
  ville: string;
  codePostal?: string | null;
  contactSurPlace?: string | null;
  instructions?: string | null;
};

/**
 * Modifier un site.
 *
 * L'identifiant de la société est exigé en plus de celui du site : sans
 * lui, l'adresse d'un autre client se modifierait en changeant un numéro
 * dans l'URL. La vérification ne se fait pas sur la confiance.
 */
export async function modifierSite(
  entrepriseId: string,
  siteId: string,
  site: DonneesSite
): Promise<Resultat<{ id: string }>> {
  if (!site.adresse.trim() || !site.ville.trim()) return { ok: false, erreur: "Adresse et ville sont requises." };
  const entreprise = await db.entreprise.findUnique({ where: { id: entrepriseId }, select: { clientId: true } });
  if (!entreprise) return { ok: false, erreur: "Société inconnue." };
  const modifies = await db.adresse.updateMany({
    where: { id: siteId, clientId: entreprise.clientId },
    data: {
      libelle: site.libelle?.trim() || null,
      adresse: site.adresse.trim(),
      ville: site.ville.trim(),
      codePostal: site.codePostal?.trim() || null,
      contactSurPlace: site.contactSurPlace?.trim() || null,
      instructions: site.instructions?.trim() || null,
      // Une adresse modifiée doit être regéocodée avant d'être utilisée.
      latitude: null,
      longitude: null,
    },
  });
  if (modifies.count === 0) return { ok: false, erreur: "Site introuvable." };
  return { ok: true, valeur: { id: siteId } };
}

/**
 * Retirer un site.
 *
 * Deux cas, et le bon se choisit tout seul : un site jamais utilisé
 * disparaît ; un site qui porte des rendez-vous est archivé. Effacer le
 * second ferait perdre l'adresse d'interventions déjà facturées — une
 * facture doit pouvoir dire où la prestation a eu lieu.
 */
export async function retirerSite(
  entrepriseId: string,
  siteId: string
): Promise<Resultat<{ archive: boolean }>> {
  const entreprise = await db.entreprise.findUnique({ where: { id: entrepriseId }, select: { clientId: true } });
  if (!entreprise) return { ok: false, erreur: "Société inconnue." };
  const site = await db.adresse.findFirst({
    where: { id: siteId, clientId: entreprise.clientId },
    select: { id: true, _count: { select: { rendezVous: true } } },
  });
  if (!site) return { ok: false, erreur: "Site introuvable." };

  if (site._count.rendezVous === 0) {
    await db.adresse.delete({ where: { id: siteId } });
    return { ok: true, valeur: { archive: false } };
  }
  await db.adresse.update({ where: { id: siteId }, data: { actif: false } });
  return { ok: true, valeur: { archive: true } };
}

// --- Retrait d'une société -------------------------------------------------

/**
 * Retirer une société de l'Espace Pro.
 *
 * Ses comptes ne se connectent plus, elle sort de toutes les listes, et
 * plus personne ne réserve en son nom. Mais ses rendez-vous, ses factures,
 * ses avoirs et ses règlements restent intacts : une pièce comptable se
 * conserve, elle ne s'efface pas parce qu'un client s'en va. Le livre de
 * recettes doit rester complet, et il le reste.
 */
export async function archiverEntreprise(
  entrepriseId: string,
  acteur: string
): Promise<Resultat<{ comptesRevoques: number; facturesConservees: number }>> {
  const entreprise = await db.entreprise.findUnique({
    where: { id: entrepriseId },
    select: { id: true, archiveeLe: true },
  });
  if (!entreprise) return { ok: false, erreur: "Société inconnue." };
  if (entreprise.archiveeLe) return { ok: false, erreur: "Société déjà retirée." };

  return db.$transaction(async (tx) => {
    const facturesConservees = await tx.rendezVous.count({
      where: { entrepriseId, numeroFacture: { not: null } },
    });
    // Les comptes sont désactivés, pas supprimés : l'audit doit continuer
    // de dire qui a réservé quoi, et un nom d'utilisateur effacé rendrait
    // l'historique illisible.
    const comptes = await tx.utilisateur.updateMany({
      where: { entrepriseId },
      data: { actif: false },
    });
    // Les invitations en cours deviennent sans objet.
    await tx.invitation.deleteMany({ where: { entrepriseId, utiliseeLe: null } });
    await tx.entreprise.update({
      where: { id: entrepriseId },
      data: { archiveeLe: new Date(), archiveePar: acteur, statut: "SUSPENDUE" },
    });
    return { ok: true as const, valeur: { comptesRevoques: comptes.count, facturesConservees } };
  });
}

/**
 * Efface une société, pour de bon.
 *
 * C'est la seule opération de ce fichier qui ne laisse rien derrière elle,
 * et elle n'est donc permise que lorsqu'il n'y a rien à conserver : pas un
 * rendez-vous, pas une facture. Dès qu'une pièce comptable existe, la base
 * refuserait elle-même l'effacement — autant le dire avant, et proposer le
 * retrait, qui garde l'historique et ne coupe que les accès.
 */
export async function supprimerEntreprise(
  entrepriseId: string
): Promise<Resultat<{ raisonSociale: string; siret: string }>> {
  const entreprise = await db.entreprise.findUnique({
    where: { id: entrepriseId },
    select: { clientId: true, raisonSociale: true, siret: true },
  });
  if (!entreprise) return { ok: false, erreur: "Société inconnue." };

  /*
   * Ce qui se conserve, ce sont les pièces comptables, pas les traces. Une
   * facture émise, un avoir, un acompte débité : la loi les garde dix ans et
   * rien ne les efface. Un rendez-vous jamais facturé ni encaissé n'est
   * aucune de ces choses — refuser l'effacement pour lui enfermerait les
   * sociétés d'essai dans la base à vie.
   */
  const [factures, avoirs, encaisses, rendezVous] = await Promise.all([
    db.rendezVous.count({ where: { entrepriseId, numeroFacture: { not: null } } }),
    db.avoir.count({ where: { rendezVous: { entrepriseId } } }),
    db.rendezVous.count({ where: { entrepriseId, acompteStatut: "PAYE" } }),
    db.rendezVous.count({ where: { entrepriseId } }),
  ]);
  const pieces = [
    factures > 0 && `${factures} facture${factures > 1 ? "s" : ""}`,
    avoirs > 0 && `${avoirs} avoir${avoirs > 1 ? "s" : ""}`,
    encaisses > 0 && `${encaisses} acompte${encaisses > 1 ? "s" : ""} encaissé${encaisses > 1 ? "s" : ""}`,
  ].filter(Boolean);
  if (pieces.length > 0) {
    return {
      ok: false,
      erreur:
        `Cette société porte ${pieces.join(" et ")}. Ces pièces se conservent : ` +
        "retirez-la plutôt, ses accès tombent et son historique reste.",
    };
  }

  // Effacer la fiche client suffit : la société, ses contrats, ses
  // invitations, ses comptes, ses sites et ses véhicules la suivent par
  // cascade. Les rendez-vous, eux, ne cascadent pas — et c'est voulu : rien
  // ne doit pouvoir emporter une prestation par ricochet. Ici ils partent
  // explicitement, et seulement parce qu'on vient de vérifier qu'aucun ne
  // porte de pièce comptable. Le journal d'audit ne référence rien de tout
  // cela — il reste, et c'est la seule trace que l'effacement n'emporte pas.
  await db.$transaction(async (tx) => {
    if (rendezVous > 0) await tx.rendezVous.deleteMany({ where: { entrepriseId } });
    await tx.client.delete({ where: { id: entreprise.clientId } });
  });
  return { ok: true, valeur: { raisonSociale: entreprise.raisonSociale, siret: entreprise.siret } };
}

/** Ce qu'une suppression emporterait, pour le dire avant de la faire. */
export async function porteeDuRetrait(entrepriseId: string) {
  const [rendezVous, factures, avoirs, encaisses, comptes, vehicules] = await Promise.all([
    db.rendezVous.count({ where: { entrepriseId } }),
    db.rendezVous.count({ where: { entrepriseId, numeroFacture: { not: null } } }),
    db.avoir.count({ where: { rendezVous: { entrepriseId } } }),
    db.rendezVous.count({ where: { entrepriseId, acompteStatut: "PAYE" } }),
    db.utilisateur.count({ where: { entrepriseId, actif: true } }),
    db.entreprise
      .findUnique({ where: { id: entrepriseId }, select: { client: { select: { _count: { select: { vehicules: true } } } } } })
      .then((e) => e?.client._count.vehicules ?? 0),
  ]);
  // Le même critère que supprimerEntreprise, pour que l'écran ne propose
  // jamais un effacement que la règle refusera.
  const effacable = factures + avoirs + encaisses === 0;
  return { rendezVous, factures, avoirs, encaisses, comptes, vehicules, effacable };
}

// --- Invitations -----------------------------------------------------------

function empreinte(jeton: string) {
  return createHash("sha256").update(jeton).digest("hex");
}

/**
 * Crée une invitation et rend le jeton EN CLAIR, une seule fois.
 *
 * Seule son empreinte est stockée, comme pour un mot de passe : une fuite
 * de la base ne donne accès à aucun espace. Le jeton n'existe donc que le
 * temps de partir dans l'e-mail.
 */
export async function creerInvitation(
  entrepriseId: string,
  email: string,
  role: RoleUtilisateur,
  envoyeePar: string
): Promise<Resultat<{ jeton: string; expireLe: Date }>> {
  const adresse = email.trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(adresse)) return { ok: false, erreur: "Adresse e-mail invalide." };
  if (!role.startsWith("PRO_")) return { ok: false, erreur: "Rôle professionnel attendu." };

  const deja = await db.utilisateur.findUnique({
    where: { email: adresse },
    select: { id: true, actif: true, entrepriseId: true },
  });
  // Un compte endormi de cette même société n'est pas un obstacle : c'est
  // précisément ce que l'invitation vient réveiller quand la société
  // revient après un retrait. Tout autre compte, lui, bloque.
  if (deja && !(deja.entrepriseId === entrepriseId && !deja.actif)) {
    return { ok: false, erreur: "Un compte existe déjà avec cette adresse." };
  }

  const jeton = randomBytes(32).toString("base64url");
  const expireLe = new Date(Date.now() + DUREE_INVITATION_JOURS * 86400000);
  await db.invitation.create({
    data: { entrepriseId, email: adresse, role, jetonHash: empreinte(jeton), expireLe, envoyeePar },
  });
  return { ok: true, valeur: { jeton, expireLe } };
}

/** L'invitation que désigne ce jeton, si elle est encore valable. */
export async function invitationValide(jeton: string, tx: Tx = db) {
  const ligne = await tx.invitation.findUnique({
    where: { jetonHash: empreinte(jeton) },
    include: { entreprise: { select: { id: true, raisonSociale: true, logoUrl: true } } },
  });
  if (!ligne || ligne.utiliseeLe || ligne.expireLe.getTime() < Date.now()) return null;
  return ligne;
}

/**
 * Crée le compte au bout d'une invitation.
 *
 * À usage unique : l'invitation est marquée consommée dans la même
 * transaction que la création du compte, donc un jeton rejoué ne crée rien.
 */
export async function accepterInvitation(
  jeton: string,
  motDePasse: string,
  nom: string
): Promise<Resultat<{ id: string; email: string; role: RoleUtilisateur; entrepriseId: string }>> {
  if (motDePasse.length < 10) {
    return { ok: false, erreur: "Le mot de passe doit faire au moins 10 caractères." };
  }
  const invitation = await invitationValide(jeton);
  if (!invitation) return { ok: false, erreur: "Cette invitation n'est plus valable." };

  const hash = await hashMotDePasse(motDePasse);
  try {
    const compte = await db.$transaction(async (tx) => {
      const consommee = await tx.invitation.updateMany({
        where: { id: invitation.id, utiliseeLe: null },
        data: { utiliseeLe: new Date() },
      });
      if (consommee.count === 0) throw new Error("Cette invitation a déjà été utilisée.");
      const existant = await tx.utilisateur.findUnique({
        where: { email: invitation.email },
        select: { id: true, entrepriseId: true },
      });
      if (existant && existant.entrepriseId !== invitation.entrepriseId) {
        throw new Error("Cette adresse est déjà utilisée par un autre compte.");
      }
      if (existant) {
        // Le compte dormait depuis le retrait de la société. L'invitation
        // le réveille avec un mot de passe neuf, plutôt que d'échouer sur
        // une adresse que son propre ancien compte occupe encore.
        return tx.utilisateur.update({
          where: { id: existant.id },
          data: { passwordHash: hash, role: invitation.role, nom: nom.trim() || undefined, actif: true },
          select: { id: true, email: true, role: true, entrepriseId: true },
        });
      }
      return tx.utilisateur.create({
        data: {
          email: invitation.email,
          passwordHash: hash,
          role: invitation.role,
          nom: nom.trim() || null,
          entrepriseId: invitation.entrepriseId,
        },
        select: { id: true, email: true, role: true, entrepriseId: true },
      });
    });
    return { ok: true, valeur: { ...compte, entrepriseId: compte.entrepriseId! } };
  } catch (erreur) {
    return { ok: false, erreur: erreur instanceof Error ? erreur.message : "Création impossible." };
  }
}

/** Retire l'accès d'un utilisateur à l'espace de sa société. */
export async function retirerAcces(entrepriseId: string, utilisateurId: string): Promise<Resultat<null>> {
  const retire = await db.utilisateur.updateMany({
    where: { id: utilisateurId, entrepriseId },
    data: { actif: false },
  });
  if (retire.count === 0) return { ok: false, erreur: "Compte introuvable dans cette société." };
  return { ok: true, valeur: null };
}

// --- Paiements -------------------------------------------------------------

/**
 * Enregistre un règlement reçu, et recalcule le statut de la facture.
 *
 * Le statut n'est jamais saisi : il se déduit du total, de ce qui a été
 * encaissé et de l'échéance. Saisi à la main, il se désynchroniserait au
 * premier versement partiel.
 */
export async function enregistrerPaiement(
  rendezVousId: string,
  montant: number,
  date: string,
  moyen: string,
  reference: string | null,
  acteur: string
): Promise<Resultat<{ encaisse: number; reste: number }>> {
  if (!(montant > 0)) return { ok: false, erreur: "Le montant doit être positif." };
  const quand = new Date(`${date}T00:00:00.000Z`);
  if (Number.isNaN(quand.getTime())) return { ok: false, erreur: "Date invalide." };

  const resultat = await db.$transaction(async (tx) => {
    const facture = await tx.rendezVous.findUnique({
      where: { id: rendezVousId },
      select: { prixTotal: true, dateEcheance: true, numeroFacture: true },
    });
    if (!facture || !facture.numeroFacture) return null;

    await tx.paiementFacture.create({
      data: { rendezVousId, montant, date: quand, moyen, reference, saisiPar: acteur },
    });
    const versements = await tx.paiementFacture.findMany({
      where: { rendezVousId },
      select: { montant: true },
    });
    const encaisse = Math.round(versements.reduce((s, p) => s + p.montant.toNumber(), 0) * 100) / 100;
    const total = facture.prixTotal.toNumber();
    await tx.rendezVous.update({
      where: { id: rendezVousId },
      data: { statutPaiement: statutPaiement(total, encaisse, facture.dateEcheance) },
    });
    return { encaisse, reste: Math.round((total - encaisse) * 100) / 100 };
  });

  if (!resultat) return { ok: false, erreur: "Facture introuvable." };
  return { ok: true, valeur: resultat };
}

/**
 * Remet à jour le statut de paiement des factures échues.
 *
 * Appelé par le cron quotidien : sans lui, une facture passée d'« à payer »
 * à « en retard » pendant la nuit resterait affichée « à payer ».
 */
export async function rafraichirStatutsPaiement(): Promise<number> {
  const factures = await db.rendezVous.findMany({
    where: { numeroFacture: { not: null }, statutPaiement: { not: "PAYEE" } },
    select: { id: true, prixTotal: true, dateEcheance: true, statutPaiement: true, paiements: { select: { montant: true } } },
  });
  let changees = 0;
  for (const facture of factures) {
    const encaisse = facture.paiements.reduce((s, p) => s + p.montant.toNumber(), 0);
    const attendu = statutPaiement(facture.prixTotal.toNumber(), encaisse, facture.dateEcheance);
    if (attendu !== facture.statutPaiement) {
      await db.rendezVous.update({ where: { id: facture.id }, data: { statutPaiement: attendu } });
      changees += 1;
    }
  }
  return changees;
}
