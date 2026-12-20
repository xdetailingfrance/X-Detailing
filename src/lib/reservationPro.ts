/**
 * La réservation professionnelle.
 *
 * Elle emprunte la porte des particuliers : même transaction, même verrou
 * d'avance sur la journée, même recalcul des créneaux à l'intérieur de la
 * transaction. C'est ce qui rend impossible qu'un particulier et un pro
 * prennent le même créneau, même en cliquant à la même seconde.
 *
 * Ce qui change : le prix vient de la grille du contrat, en HT, et il est
 * figé en trois montants (HT, TVA, TTC) sur la ligne du rendez-vous. Il n'y
 * a pas d'acompte — un professionnel règle par virement à échéance.
 */
import { secteurReseauDeLAdresse } from "@/lib/reseau";
import type { CategorieVehicule, RendezVous } from "@/lib/types";
import { photosInitiales } from "@/lib/types";
import { db, genToken, premierEvenement, versRdv, type Tx } from "@/lib/db";
import { creneauxDisponibles } from "@/lib/disponibilites";
import { ajouterAjustement } from "@/lib/rendezVous";
import { dateParis, jourParis } from "@/lib/heure";
import {
  normaliserPlaque,
  prixApresRemiseDuree,
  refusDeReservation,
  ventilerHt,
  MOTIF_REFUS,
  type Ventilation,
} from "@/lib/pro";
import type { ContextePro, ContratComplet, EntreprisePro } from "@/lib/espacePro";

export type ResultatPro<T> = { ok: true; valeur: T } | { ok: false; erreur: string };

/**
 * La ligne de grille qui s'applique à cette prestation et ce véhicule.
 *
 * Une ligne portant la catégorie l'emporte sur la ligne « toutes
 * catégories » : c'est l'option du cahier des charges, un prix différent
 * par catégorie quand le client en veut un, un prix unique sinon.
 */
export function tarifApplicable(contrat: ContratComplet, packId: string, categorie: CategorieVehicule) {
  const lignes = contrat.tarifs.filter((t) => t.actif && t.packId === packId);
  return lignes.find((t) => t.categorie === categorie) ?? lignes.find((t) => t.categorie === null) ?? null;
}

export type PrixPro = {
  tarifId: string;
  packNom: string;
  dureeMinutes: number;
  ventilation: Ventilation;
};

/**
 * Le prix d'une prestation au contrat, remise de durée comprise.
 *
 * Calculé côté serveur, jamais reçu du navigateur : le formulaire affiche
 * le même chiffre parce qu'il applique les mêmes règles pures
 * (src/lib/pro.ts), pas parce qu'on lui fait confiance.
 */
export function calculerPrixPro(
  contrat: ContratComplet,
  packId: string,
  categorie: CategorieVehicule
): ResultatPro<PrixPro> {
  const tarif = tarifApplicable(contrat, packId, categorie);
  if (!tarif) {
    return { ok: false, erreur: "Cette prestation n'est pas prévue à votre contrat." };
  }
  const prixHt = prixApresRemiseDuree(tarif.prixHt, contrat.remiseDureePourcent);
  return {
    ok: true,
    valeur: {
      tarifId: tarif.id,
      packNom: tarif.pack.nom,
      dureeMinutes: tarif.dureeMinutes,
      ventilation: ventilerHt(prixHt, contrat.tauxTva),
    },
  };
}

/** Toutes les prestations ouvertes à cette société, prix HT et TTC. */
export function catalogueDuContrat(contrat: ContratComplet, categorie: CategorieVehicule) {
  const packIds = [...new Set(contrat.tarifs.filter((t) => t.actif).map((t) => t.packId))];
  return packIds
    .map((packId) => {
      const prix = calculerPrixPro(contrat, packId, categorie);
      if (!prix.ok) return null;
      return { packId, ...prix.valeur };
    })
    .filter((ligne): ligne is NonNullable<typeof ligne> => ligne !== null)
    .sort((a, b) => a.ventilation.ht - b.ventilation.ht);
}

export type DonneesReservationPro = {
  jour: string; // AAAA-MM-JJ
  heure: string; // HH:mm
  packId: string;
  categorie: CategorieVehicule;
  plaque: string;
  modele?: string | null;
  couleur?: string | null;
  siteId: string;
  pretPour?: string | null;
  contactSurPlace?: string | null;
  emplacementCles?: string | null;
  commentaire?: string | null;
};

/**
 * Pose un rendez-vous pour la société du contexte.
 *
 * Le verrou d'avance porte sur la journée, comme pour la réservation
 * publique : deux réservations simultanées sur le même jour s'exécutent
 * l'une après l'autre, et la seconde revérifie les créneaux avant d'écrire.
 */
export async function creerReservationPro(
  ctx: ContextePro,
  entreprise: EntreprisePro,
  contrat: ContratComplet,
  donnees: DonneesReservationPro
): Promise<ResultatPro<RendezVous>> {
  if (ctx.lectureSeule) return { ok: false, erreur: "Mode aperçu : aucune réservation n'est posée." };

  const creneau = dateParis(donnees.jour, donnees.heure);
  if (Number.isNaN(creneau.getTime())) return { ok: false, erreur: "Créneau invalide." };

  const refus = refusDeReservation(entreprise, contrat, creneau);
  if (refus) return { ok: false, erreur: MOTIF_REFUS[refus] };

  const prix = calculerPrixPro(contrat, donnees.packId, donnees.categorie);
  if (!prix.ok) return prix;

  const plaque = normaliserPlaque(donnees.plaque);
  if (plaque.length < 4) return { ok: false, erreur: "Indiquez la plaque du véhicule." };

  try {
    const rdv = await db.$transaction(async (tx) => {
      // Même verrou que la réservation publique, et sur la même clé : c'est
      // lui qui sérialise les deux parcours.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`reservation:${donnees.jour}`}))`;

      const secteurReseauId = await secteurReseauDeLAdresse(donnees.siteId, tx);
      const libres = await creneauxDisponibles(donnees.jour, prix.valeur.dureeMinutes, tx, {
        secteurReseauId,
        pro: true,
        tamponMinutes: contrat.tamponTrajetMinutes,
        delaiMinimumMinutes: contrat.delaiMinHeures * 60,
        horizonJours: contrat.horizonJours,
      });
      if (!libres.includes(donnees.heure)) {
        throw new Error("Ce créneau n'est plus disponible, choisissez-en un autre.");
      }

      // Le site doit appartenir à la société : une adresse d'un autre
      // client n'est pas une adresse d'intervention.
      const site = await tx.adresse.findFirst({
        where: { id: donnees.siteId, clientId: entreprise.clientId },
      });
      if (!site) throw new Error("Site d'intervention inconnu.");

      // Un véhicule déjà venu est reconnu par sa plaque, et son modèle
      // complété s'il manquait : la flotte ne se duplique pas à chaque
      // passage.
      const existant = await tx.vehicule.findFirst({
        where: { clientId: entreprise.clientId, immatriculation: plaque },
      });
      const vehicule = existant
        ? await tx.vehicule.update({
            where: { id: existant.id },
            data: {
              modele: donnees.modele?.trim() || existant.modele,
              categorie: donnees.categorie,
            },
          })
        : await tx.vehicule.create({
            data: {
              clientId: entreprise.clientId,
              categorie: donnees.categorie,
              immatriculation: plaque,
              modele: donnees.modele?.trim() || null,
              marque: donnees.couleur?.trim() || null,
            },
          });

      const ligne = await tx.rendezVous.create({
        data: {
          clientId: entreprise.clientId,
          vehiculeId: vehicule.id,
          adresseId: site.id,
          secteurId: secteurReseauId,
          packId: donnees.packId,
          categorieVehicule: donnees.categorie,
          dateHeure: creneau,
          dureeMinutes: prix.valeur.dureeMinutes,
          // Le TTC reste la colonne de référence de toute l'application ;
          // le HT et la TVA sont conservés parce qu'un professionnel lit en
          // HT et que les recalculer ferait dériver la facture.
          prixTotal: prix.valeur.ventilation.ttc,
          prixHt: prix.valeur.ventilation.ht,
          montantTva: prix.valeur.ventilation.tva,
          tauxTva: contrat.tauxTva,
          // Pas d'acompte : le règlement se fait par virement à échéance.
          acompte: 0,
          source: "ESPACE_PRO",
          statut: contrat.modeValidation === "AUTOMATIQUE" ? "CONFIRME" : "EN_ATTENTE",
          entrepriseId: entreprise.id,
          contratId: contrat.id,
          reserveParId: ctx.role === "DIRECTION" ? null : ctx.utilisateurId,
          pretPour: donnees.pretPour?.trim() || null,
          contactSurPlace: donnees.contactSurPlace?.trim() || site.contactSurPlace,
          emplacementCles: donnees.emplacementCles?.trim() || null,
          commentairePro: donnees.commentaire?.trim() || null,
          suiviToken: genToken(),
          photosAvant: photosInitiales(),
          photosApres: photosInitiales(),
          historique: premierEvenement(
            `Réservé depuis l'Espace Pro par ${ctx.email} — ${entreprise.raisonSociale}.`
          ),
        },
      });
      return versRdv(ligne);
    });
    return { ok: true, valeur: rdv };
  } catch (erreur) {
    return { ok: false, erreur: erreur instanceof Error ? erreur.message : "Réservation impossible." };
  }
}

/**
 * Plusieurs véhicules d'un coup.
 *
 * Les véhicules se placent les uns après les autres sur les créneaux
 * libres, à partir de celui choisi : le premier prend l'heure demandée, les
 * suivants le prochain créneau disponible — le même jour s'il reste de la
 * place, le jour suivant sinon. Chaque réservation garde sa propre
 * transaction : un véhicule refusé n'annule pas ceux déjà posés, et le
 * retour dit exactement ce qui est passé.
 */
export async function creerReservationsPro(
  ctx: ContextePro,
  entreprise: EntreprisePro,
  contrat: ContratComplet,
  base: Omit<DonneesReservationPro, "plaque" | "modele">,
  vehicules: { plaque: string; modele?: string | null }[],
  joursMaximum = 14
): Promise<{ poses: RendezVous[]; refus: { plaque: string; erreur: string }[] }> {
  const poses: RendezVous[] = [];
  const refus: { plaque: string; erreur: string }[] = [];
  let jour = base.jour;
  let heure: string | null = base.heure;
  const secteurReseauId = await secteurReseauDeLAdresse(base.siteId);

  for (const vehicule of vehicules) {
    const prix = calculerPrixPro(contrat, base.packId, base.categorie);
    if (!prix.ok) {
      refus.push({ plaque: vehicule.plaque, erreur: prix.erreur });
      continue;
    }

    // Cherche le prochain créneau réellement libre, en repartant de celui
    // demandé puis en avançant dans la journée, puis dans les jours
    // suivants.
    let trouve: { jour: string; heure: string } | null = null;
    for (let essai = 0; essai < joursMaximum && !trouve; essai += 1) {
      const libres = await creneauxDisponibles(jour, prix.valeur.dureeMinutes, db, {
        secteurReseauId,
        pro: true,
        tamponMinutes: contrat.tamponTrajetMinutes,
        delaiMinimumMinutes: contrat.delaiMinHeures * 60,
        horizonJours: contrat.horizonJours,
      });
      const candidats = heure ? libres.filter((h) => h >= heure!) : libres;
      if (candidats.length > 0) {
        trouve = { jour, heure: candidats[0] };
      } else {
        jour = jourParis(new Date(dateParis(jour).getTime() + 86400000));
        heure = null;
      }
    }

    if (!trouve) {
      refus.push({ plaque: vehicule.plaque, erreur: "Aucun créneau libre dans les deux semaines." });
      continue;
    }

    const resultat = await creerReservationPro(ctx, entreprise, contrat, {
      ...base,
      jour: trouve.jour,
      heure: trouve.heure,
      plaque: vehicule.plaque,
      modele: vehicule.modele,
    });
    if (resultat.ok) {
      poses.push(resultat.valeur);
      jour = trouve.jour;
      // Le véhicule suivant va sur un créneau strictement postérieur.
      heure = trouve.heure;
      const suivants = await creneauxDisponibles(jour, prix.valeur.dureeMinutes, db, { pro: true, secteurReseauId });
      const apres = suivants.filter((h) => h > trouve!.heure);
      if (apres.length === 0) {
        jour = jourParis(new Date(dateParis(jour).getTime() + 86400000));
        heure = null;
      } else {
        heure = apres[0];
      }
    } else {
      refus.push({ plaque: vehicule.plaque, erreur: resultat.erreur });
    }
  }

  return { poses, refus };
}

/**
 * Une correction de montant sur une prestation professionnelle.
 *
 * Deux différences avec la correction posée chez un particulier : le
 * montant s'entend HT, parce que c'est la seule unité dans laquelle un
 * contrat professionnel est écrit, et les trois montants figés sur la
 * ligne sont reventilés ensemble.
 *
 * Sans cette reventilation, le TTC bougeait et le HT restait celui de la
 * réservation : la facture annonçait alors une TVA qui ne tombait pas
 * juste, ce qu'un contrôle voit tout de suite.
 */
export async function corrigerMontantPro(
  rdv: RendezVous,
  montantHt: number,
  motif: string,
  tx: Tx = db
): Promise<ResultatPro<{ ht: number; tva: number; ttc: number }>> {
  if (!Number.isFinite(montantHt) || montantHt === 0) return { ok: false, erreur: "Montant nul." };
  /*
   * Un supplément facturé à une société se justifie par une image.
   *
   * La société ne voit pas la prestation : elle reçoit une facture plus
   * élevée que la grille de son contrat, et son comptable demandera
   * pourquoi. Une photo au dossier répond sans discussion.
   *
   * La contrainte ne vaut que dans le sens qui coûte de l'argent au
   * client : retirer un montant n'a jamais besoin d'être prouvé.
   */
  if (montantHt > 0 && rdv.photosAvant.length === 0 && rdv.photosApres.length === 0) {
    return { ok: false, erreur: "Ajoutez d'abord une photo qui justifie le supplément." };
  }
  const taux = rdv.tauxTva ?? 0.2;
  const ancienHt = rdv.prixHt ?? 0;
  const nouveauHt = Math.round((ancienHt + montantHt) * 100) / 100;
  if (nouveauHt <= 0) return { ok: false, erreur: "La correction dépasse le montant de la prestation." };

  // Le TTC se recalcule depuis le HT total, jamais en additionnant des TTC
  // de lignes : deux arrondis successifs décalent la facture d'un centime.
  const ventilation = ventilerHt(nouveauHt, taux);
  const delta = Math.round((ventilation.ttc - rdv.prixTotal) * 100) / 100;
  const ajustement = await ajouterAjustement(rdv, delta, motif, tx);
  if (!ajustement.ok) return { ok: false, erreur: ajustement.error };

  rdv.prixHt = nouveauHt;
  rdv.montantTva = ventilation.tva;
  // Écriture étroite et explicite : ces deux colonnes restent hors de
  // enregistrerRdv pour qu'aucune mise à jour ordinaire ne puisse réécrire
  // un prix figé par inadvertance.
  await tx.rendezVous.update({
    where: { id: rdv.id },
    data: { prixHt: nouveauHt, montantTva: ventilation.tva },
  });
  return { ok: true, valeur: { ht: nouveauHt, tva: ventilation.tva, ttc: ventilation.ttc } };
}
