// Actions sur les rendez-vous partagées entre les routes du back-office,
// la réservation en ligne et l'assistante Lola : mêmes règles de prix,
// d'affectation et de SMS automatiques, quel que soit le point d'entrée.
import { acompteAilleurs, rattacherLicencie } from "@/lib/reseau";
import type { RendezVous, SourceRendezVous, StatutRendezVous, Sms } from "@/lib/types";
import { photosInitiales } from "@/lib/types";
import { ConflitDeVersion, db, enregistrerRdv, genToken, historiserRdv, premierEvenement, versRdv, type Tx } from "@/lib/db";
import { MODELES_SMS, smsAuClient } from "@/lib/sms";
import { emailAffectationOperateur } from "@/lib/email";
import { encaisserAcompte, libererAcompte } from "@/lib/paiement";
import { formatParis } from "@/lib/heure";
import { mentionPromotion } from "@/lib/promotions";
import { promotionApplicable } from "@/lib/queries";

export const TAUX_ACOMPTE = 0.1; // acompte de 10 % à la réservation

/**
 * Délai avant le créneau au-delà duquel l'annulation n'est plus possible et
 * l'acompte reste acquis. Purement contractuel : rien ne l'applique au
 * runtime. Lu par les CGV et par la FAQ publique — les deux doivent
 * annoncer le même chiffre, sous peine d'un engagement contradictoire.
 */
export const DELAI_ANNULATION_HEURES = 24;

export type Resultat<T> = { ok: true; valeur: T } | { ok: false; erreur: string };

// Calcul du prix côté serveur, JAMAIS reçu du client : grille PackTarif
// (prestation + catégorie du véhicule) + options. Une option facturée à
// l'unité (ex. par siège) apparaît dans optionIds autant de fois que la
// quantité choisie.
//
// La promotion en cours est appliquée ici, et nulle part ailleurs : site
// public, back-office, devis et assistante passent tous par cette fonction,
// donc le prix affiché au client est celui qui sera facturé. Elle ne porte
// que sur le tarif de la formule — les options restent à leur prix
// (src/lib/promotions.ts).
export async function calculerPrix(
  packId: string,
  categorie: RendezVous["categorieVehicule"],
  optionIds: string[],
  tx: Tx = db
): Promise<
  Resultat<{
    prixTotal: number;
    /** Le même total sans promotion : c'est le prix barré. */
    prixPlein: number;
    acompte: number;
    lignes: { optionId: string; prixUnitaire: number; quantite: number }[];
    dureeMinMinutes: number;
    promotion: { id: string; nom: string; mention: string; montant: number } | null;
  }>
> {
  const pack = await tx.pack.findUnique({ where: { id: packId }, include: { tarifs: true } });
  if (!pack) return { ok: false, erreur: "pack inconnu" };
  const tarif = pack.tarifs.find((t) => t.categorie === categorie);
  if (!tarif) {
    return {
      ok: false,
      erreur: `Tarif non paramétré pour le pack "${pack.nom}" et la catégorie ${categorie}. À renseigner dans Packs & tarifs.`,
    };
  }

  const quantites = new Map<string, number>();
  for (const id of optionIds) quantites.set(id, (quantites.get(id) ?? 0) + 1);
  const options = await tx.option.findMany({ where: { id: { in: [...quantites.keys()] }, actif: true } });
  if (options.length !== quantites.size) return { ok: false, erreur: "une ou plusieurs options sont invalides" };
  const lignes = options.map((o) => ({ optionId: o.id, prixUnitaire: o.prix.toNumber(), quantite: quantites.get(o.id)! }));
  for (const ligne of lignes) {
    const max = options.find((o) => o.id === ligne.optionId)?.quantiteMax ?? 1;
    if (ligne.quantite > max) return { ok: false, erreur: "quantité d'option invalide" };
  }

  const tarifPlein = tarif.prix.toNumber();
  const retenue = await promotionApplicable(packId, tarifPlein, tx);
  const totalOptions = lignes.reduce((t, l) => t + l.prixUnitaire * l.quantite, 0);
  const prixPlein = Math.round((tarifPlein + totalOptions) * 100) / 100;
  const prixTotal = Math.round(((retenue?.prix ?? tarifPlein) + totalOptions) * 100) / 100;
  const acompte = Math.round(prixTotal * TAUX_ACOMPTE * 100) / 100;
  return {
    ok: true,
    valeur: {
      prixTotal,
      prixPlein,
      acompte,
      lignes,
      dureeMinMinutes: pack.dureeMinMinutes,
      promotion: retenue
        ? {
            id: retenue.promotion.id,
            nom: retenue.promotion.nom,
            mention: mentionPromotion(retenue.promotion),
            montant: retenue.remise,
          }
        : null,
    },
  };
}

// Crée le RDV sans opérateur (EN_ATTENTE), prix recalculé côté serveur.
export async function creerRendezVous(
  donnees: {
    clientId: string;
    vehiculeId: string;
    adresseId: string;
    packId: string;
    dateHeure: Date;
    optionIds?: string[];
    secteurId?: string | null;
    dureeMinutes?: number | null;
    /**
     * Remise commerciale, en pourcentage des prestations. Les frais de
     * déplacement en sont exclus : ils couvrent un coût réel, pas une marge
     * sur laquelle négocier.
     */
    remisePourcent?: number;
    /**
     * Prix total convenu de vive voix, qui remplace le chiffrage.
     *
     * Un tarif se négocie : « je vous fais 180 » n'est pas un pourcentage,
     * et obliger la direction à retrouver la remise qui tombe juste revient
     * à lui interdire de négocier. Quand ce montant est donné, c'est lui le
     * prix — la grille, la promotion et la remise ne servent plus qu'à dire
     * d'où l'on part. Déplacement et options compris : c'est le montant que
     * le client a entendu.
     */
    prixNegocie?: number | null;
    /**
     * Le total lu à l'écran avant de créer. S'il ne correspond plus (une
     * promotion vient de finir), rien n'est créé ni envoyé au client.
     */
    prixAttendu?: number | null;
    /** Supplément de route, calculé par le serveur à partir de l'adresse. */
    fraisDeplacement?: number;
    /**
     * Acompte voulu. Absent : 10 % du total, la règle habituelle. 0 : aucun
     * acompte — un client fidèle, un professionnel, un geste commercial. La
     * valeur est bornée au total : on n'encaisse pas plus que la prestation.
     */
    acompte?: number | null;
    distanceKm?: number | null;
    source?: SourceRendezVous;
    notes?: string | null;
    libelle?: string;
  },
  tx: Tx = db
): Promise<Resultat<RendezVous>> {
  if (Number.isNaN(donnees.dateHeure.getTime())) return { ok: false, erreur: "date invalide" };

    const vehicule = await tx.vehicule.findUnique({ where: { id: donnees.vehiculeId } });
    if (!vehicule || vehicule.clientId !== donnees.clientId) return { ok: false, erreur: "véhicule inconnu" };
    const adresse = await tx.adresse.findUnique({ where: { id: donnees.adresseId } });
    if (!adresse || adresse.clientId !== donnees.clientId) return { ok: false, erreur: "adresse inconnue" };

    const prix = await calculerPrix(donnees.packId, vehicule.categorie, donnees.optionIds ?? [], tx);
    if (!prix.ok) return prix;

    // Le déplacement s'ajoute aux prestations, et l'acompte porte sur le tout :
    // c'est le montant que le client voit avant de payer.
    const fraisDeplacement = Math.max(0, donnees.fraisDeplacement ?? 0);
    // La remise commerciale s'applique au prix déjà remisé par la promotion
    // en cours : elle est consentie en plus de l'opération, pas à sa place.
    const remisePourcent =
      donnees.prixNegocie != null ? 0 : Math.min(100, Math.max(0, donnees.remisePourcent ?? 0));
    const remiseMontant = Math.round(prix.valeur.prixTotal * remisePourcent) / 100;
    /*
     * Le prix négocié remplace le chiffrage, il ne s'y ajoute pas.
     *
     * Il doit couvrir au moins les options et le déplacement, sans quoi la
     * facture afficherait une prestation négative : ses lignes doivent
     * continuer de s'additionner jusqu'au total annoncé.
     */
    const plancherNegocie =
      Math.round((prix.valeur.lignes.reduce((t, l) => t + l.prixUnitaire * l.quantite, 0) + fraisDeplacement) * 100) /
      100;
    if (donnees.prixNegocie != null) {
      if (!Number.isFinite(donnees.prixNegocie) || donnees.prixNegocie < 0) {
        return { ok: false, erreur: "Prix invalide." };
      }
      if (donnees.prixNegocie < plancherNegocie) {
        return {
          ok: false,
          erreur: `Le prix doit couvrir au moins les options et le déplacement, soit ${plancherNegocie.toFixed(2)} €.`,
        };
      }
    }
    const prixTotal =
      donnees.prixNegocie != null
        ? Math.round(donnees.prixNegocie * 100) / 100
        : Math.round((prix.valeur.prixTotal - remiseMontant + fraisDeplacement) * 100) / 100;
    if (donnees.prixAttendu != null && Math.abs(donnees.prixAttendu - prixTotal) > 0.005) {
      return {
        ok: false,
        erreur: `Le prix a changé entre-temps : ${prixTotal.toFixed(2).replace(".", ",")} €. Rien n'a été créé, rouvrez la page pour vérifier.`,
      };
    }
    const acompte =
      donnees.acompte == null
        ? Math.round(prixTotal * TAUX_ACOMPTE * 100) / 100
        : Math.round(Math.min(Math.max(0, donnees.acompte), prixTotal) * 100) / 100;

    const ligne = await tx.rendezVous.create({
      data: {
        clientId: donnees.clientId,
        vehiculeId: donnees.vehiculeId,
        adresseId: donnees.adresseId,
        packId: donnees.packId,
        categorieVehicule: vehicule.categorie,
        secteurId: donnees.secteurId ?? null,
        dateHeure: donnees.dateHeure,
        dureeMinutes: donnees.dureeMinutes ?? prix.valeur.dureeMinMinutes,
        prixTotal,
        acompte,
        remisePourcent,
        remiseMontant,
        // Figées : l'opération se terminera, la facture devra continuer de
        // l'expliquer. Un prix négocié, lui, se substitue à la promotion :
        // l'afficher en ligne ferait compter deux fois la même faveur.
        promotionNom: donnees.prixNegocie != null ? null : prix.valeur.promotion?.nom ?? null,
        promotionMontant: donnees.prixNegocie != null ? 0 : prix.valeur.promotion?.montant ?? 0,
        fraisDeplacement,
        distanceKm: donnees.distanceKm ?? null,
        source: donnees.source ?? "TELEPHONE",
        notes: donnees.notes ?? null,
        suiviToken: genToken(),
        photosAvant: photosInitiales(),
        photosApres: photosInitiales(),
        historique: premierEvenement(
          donnees.prixNegocie != null
            ? `${donnees.libelle ?? "Rendez-vous créé."} Prix fixé à ${prixTotal.toFixed(2)} €.`
            : donnees.libelle ?? "Rendez-vous créé."
        ),
        options: { create: prix.valeur.lignes },
      },
    });
    return { ok: true, valeur: versRdv(ligne) };
}

// RDV de l'opérateur qui chevauchent le créneau donné (trajets non
// compris : le moteur d'affectation reste la référence pour la faisabilité).
export async function conflitsOperateur(operateurId: string, debut: Date, dureeMinutes: number, sauf?: string) {
  const fin = new Date(debut.getTime() + dureeMinutes * 60000);
  const candidats = await db.rendezVous.findMany({
    where: {
      operateurId,
      statut: { not: "ANNULE" },
      id: sauf ? { not: sauf } : undefined,
      dateHeure: { lt: fin, gte: new Date(debut.getTime() - 24 * 3600000) },
    },
  });
  return candidats.map(versRdv).filter((r) => r.dateHeure.getTime() + r.dureeMinutes * 60000 > debut.getTime());
}

/** Les routes l'attrapent comme un conflit, et en montrent le message. */
export class AffectationImpossible extends ConflitDeVersion {
  constructor() {
    super();
    this.message = "L'acompte de ce client est réservé à un autre licencié. Annulez la demande (rien n'est débité tant qu'elle n'est pas acceptée) pour que le client réserve à nouveau.";
  }
}

async function nomOperateur(operateurId: string) {
  const o = await db.operateur.findUnique({ where: { id: operateurId } });
  return o ? `${o.prenom} ${o.nom}`.replace(/\.$/, "") : operateurId;
}

// Affecte un opérateur (validation humaine : proposé par le moteur ou
// choisi manuellement). Ne fait rien si c'est déjà lui. Enregistre le RDV.
export async function appliquerAffectation(rdv: RendezVous, operateurId: string) {
  if (await acompteAilleurs(rdv, operateurId)) throw new AffectationImpossible();
  const changement = rdv.operateurId !== operateurId;
  rdv.operateurId = operateurId;
  await enregistrerRdv(rdv);
  await rattacherLicencie(rdv.id, operateurId);
  await db.affectationCandidat.updateMany({ where: { rendezVousId: rdv.id }, data: { retenu: false } });
  await db.affectationCandidat.updateMany({ where: { rendezVousId: rdv.id, operateurId }, data: { retenu: true }});
  if (changement) await historiserRdv(rdv, `Affecté à ${await nomOperateur(operateurId)}.`);
  // Affecter vaut accepter : la demande devient un rendez-vous ferme.
  if (rdv.acompteStatut === "AUTORISE" && rdv.statut === "EN_ATTENTE") await changerStatut(rdv, "CONFIRME");
  return changement;
}

// Notifications d'une affectation : le client par SMS, l'opérateur par
// e-mail. Les opérateurs ne reçoivent aucun SMS — l'e-mail porte l'adresse
// complète, le téléphone du client et les précisions d'accès, qu'un message
// de 160 caractères ne peut pas contenir.
export async function notifierAffectation(rdv: RendezVous, envoyePar: string) {
  const sms: Sms[] = [];
  const client = await smsAuClient(rdv, await MODELES_SMS.affectationClient(rdv), "AFFECTATION_OPERATEUR", envoyePar);
  if (client) sms.push(client);
  // L'échec d'envoi est consigné par envoyerEmail et n'empêche pas
  // l'affectation.
  await emailAffectationOperateur(rdv);
  return sms;
}

export async function trouverRendezVous(id: string, tx: Tx = db) {
    const ligne = await tx.rendezVous.findUnique({ where: { id } });
    return ligne ? versRdv(ligne) : null;
}

// Change le statut et enregistre le RDV.
export async function changerStatut(rdv: RendezVous, statut: StatutRendezVous, tx: Tx = db) {
  if (rdv.statut === statut) return;
  rdv.statut = statut;
  await enregistrerRdv(rdv, tx);
  const libelles: Partial<Record<StatutRendezVous, string>> = {
    ANNULE: "Rendez-vous annulé.",
    CONFIRME: "Rendez-vous confirmé.",
    EN_ATTENTE: "Rendez-vous remis en attente.",
  };
  await historiserRdv(rdv, libelles[statut] ?? `Statut : ${statut}.`, tx);
  // Confirmer engage : l'acompte bloqué est débité. Annuler le rend.
  if (rdv.acompteStatut === "AUTORISE" && tx === db) await (statut === "ANNULE" ? libererAcompte(rdv) : encaisserAcompte(rdv));
}

/** Somme des corrections de montant portées par un rendez-vous. */
export function totalAjustements(rdv: Pick<RendezVous, "ajustements">): number {
  return Math.round(rdv.ajustements.reduce((s, a) => s + a.montant, 0) * 100) / 100;
}

/**
 * Ajoute une correction de montant au rendez-vous.
 *
 * Les deux cas réels, sur la même prestation : elle a duré plus longtemps
 * que prévu et le client accepte 21 € de plus ; les cuirs annoncés n'ont
 * pas été traités et on lui retire 25 €. Deux raisons distinctes, donc deux
 * lignes — les fondre en « −4 € » rendrait la facture indéfendable.
 *
 * Le motif est exigé : une facture corrigée sans raison écrite ne se
 * défend ni devant un client ni devant un contrôle.
 */
export async function ajouterAjustement(
  rdv: RendezVous,
  montant: number,
  motif: string,
  tx: Tx = db
): Promise<{ ok: true; ancienTotal: number } | { ok: false; error: string }> {
  if (!Number.isFinite(montant)) return { ok: false, error: "Montant invalide." };
  const valeur = Math.round(montant * 100) / 100;
  if (valeur === 0) return { ok: false, error: "Montant nul." };
  const libelle = motif.trim().slice(0, 80);
  if (libelle.length < 3) return { ok: false, error: "Indiquez la raison de la correction." };
  if (rdv.statut === "ANNULE") return { ok: false, error: "Rendez-vous annulé." };

  const ancienTotal = rdv.prixTotal;
  const total = Math.round((ancienTotal + valeur) * 100) / 100;
  const garde = verifierTotal(rdv, total);
  if (garde) return { ok: false, error: garde };

  rdv.ajustements = [...rdv.ajustements, { montant: valeur, motif: libelle, poseAt: new Date() }];
  rdv.prixTotal = total;
  await enregistrerRdv(rdv, tx);
  await historiserRdv(
    rdv,
    `${valeur > 0 ? "Supplément" : "Réduction"} de ${Math.abs(valeur)} € (${libelle}) — total porté de ${ancienTotal} € à ${total} €.`,
    tx
  );
  return { ok: true, ancienTotal };
}

/** Retire une correction posée par erreur, par son rang dans la liste. */
export async function retirerAjustement(
  rdv: RendezVous,
  index: number,
  tx: Tx = db
): Promise<{ ok: true; ancienTotal: number } | { ok: false; error: string }> {
  const ligne = rdv.ajustements[index];
  if (!ligne) return { ok: false, error: "Correction introuvable." };
  if (rdv.statut === "ANNULE") return { ok: false, error: "Rendez-vous annulé." };

  const ancienTotal = rdv.prixTotal;
  const total = Math.round((ancienTotal - ligne.montant) * 100) / 100;
  const garde = verifierTotal(rdv, total);
  if (garde) return { ok: false, error: garde };

  rdv.ajustements = rdv.ajustements.filter((_, i) => i !== index);
  rdv.prixTotal = total;
  await enregistrerRdv(rdv, tx);
  await historiserRdv(rdv, `Correction retirée (${ligne.motif}) — total ramené à ${total} €.`, tx);
  return { ok: true, ancienTotal };
}

/** Garde-fous communs, ou null si le total proposé tient debout. */
function verifierTotal(rdv: RendezVous, total: number): string | null {
  if (total <= 0) return "Le total doit rester positif.";
  // Un acompte encaissé ne se rembourse pas par une ligne de facture :
  // laisser le total passer dessous créerait un solde négatif que rien dans
  // le système ne sait rendre.
  if ((rdv.acompteStatut === "PAYE" || rdv.acompteStatut === "AUTORISE") && total < rdv.acompte) {
    return `Le total ne peut pas descendre sous l'acompte déjà encaissé (${rdv.acompte} €).`;
  }
  return null;
}

// Déplace le RDV et l'enregistre.
export async function deplacerRendezVous(rdv: RendezVous, dateHeure: Date) {
  const avant = rdv.dateHeure;
  rdv.dateHeure = dateHeure;
  await enregistrerRdv(rdv);
  const court = (d: Date) => formatParis(d, { dateStyle: "short", timeStyle: "short" });
  await historiserRdv(rdv, `Déplacé du ${court(avant)} au ${court(dateHeure)}.`);
}

// Une facture émise ou un encaissement font du rendez-vous une pièce
// comptable : elle se conserve (et se rembourse), elle ne s'efface pas.
// Reste l'annulation, qui garde la ligne et libère le créneau.
export function suppressionDefinitivePossible(
  rdv: Pick<RendezVous, "numeroFacture" | "acompteStatut" | "paiementConfirmeAt">
) {
  return !rdv.numeroFacture && rdv.acompteStatut !== "PAYE" && rdv.acompteStatut !== "AUTORISE" && !rdv.paiementConfirmeAt;
}
