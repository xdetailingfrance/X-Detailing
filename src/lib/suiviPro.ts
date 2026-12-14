/**
 * Ce qui se passe tout seul, chaque nuit, pour les professionnels.
 *
 * Trois tâches, et toutes les trois existent parce qu'un oubli coûte de
 * l'argent : les factures échues se relancent, les contrats qui se
 * terminent se signalent avant la date, et les relevés du mois partent le
 * premier du mois suivant.
 *
 * Chaque envoi est consigné au journal d'audit. Une relance qu'on croit
 * partie et qui ne l'est pas, c'est un client qui ne paie pas et à qui on
 * n'a rien demandé.
 */
import { db } from "@/lib/db";
import { versRdv } from "@/lib/db";
import { journaliser } from "@/lib/audit";
import {
  emailFinContratProche,
  emailRelanceFacturePro,
  emailReleveMensuel,
} from "@/lib/email";
import { notifierEntreprise } from "@/lib/notificationsPro";
import { rafraichirStatutsPaiement } from "@/lib/entreprises";
import { releveDuMois } from "@/lib/relevePro";
import { jalonRelanceDuJour, joursAvantFin, JALONS_RELANCE } from "@/lib/pro";
import { debutMoisParis, jourParis, moisParis } from "@/lib/heure";

/** Les jalons d'alerte avant la fin d'un contrat, en jours. */
export const JALONS_FIN_CONTRAT = [60, 30, 7] as const;

/**
 * Relance les factures dont l'échéance tombe sur un jalon.
 *
 * Quatre jalons seulement — J−3, J+1, J+7, J+15 — et une seule relance par
 * jalon, puisqu'on ne passe qu'une fois par jour sur chaque date. Relancer
 * tous les jours ferait fuir un bon client pour trois jours de retard.
 */
export async function relancerFacturesDues(maintenant = new Date()) {
  const factures = await db.rendezVous.findMany({
    where: {
      numeroFacture: { not: null },
      entrepriseId: { not: null },
      statutPaiement: { in: ["A_PAYER", "EN_RETARD", "PARTIEL"] },
      dateEcheance: { not: null },
    },
    include: { entreprise: true, paiements: { select: { montant: true } } },
  });

  const envoyees: { facture: string; jalon: number }[] = [];
  for (const ligne of factures) {
    if (!ligne.dateEcheance || !ligne.entreprise) continue;
    const jalon = jalonRelanceDuJour(ligne.dateEcheance, maintenant);
    if (jalon === null) continue;

    // Une facture soldée entre-temps ne se relance pas, même si son statut
    // n'a pas encore été rafraîchi.
    const encaisse = ligne.paiements.reduce((somme, p) => somme + p.montant.toNumber(), 0);
    if (encaisse >= ligne.prixTotal.toNumber()) continue;

    const destinataire = ligne.entreprise.emailFacturation;
    const rdv = versRdv(ligne);
    const envoi = destinataire
      ? await emailRelanceFacturePro(rdv, jalon, destinataire)
      : { envoye: false, erreur: "aucune adresse de facturation" };

    // La cloche reste même quand l'e-mail échoue : c'est tout l'intérêt
    // d'avoir les deux.
    await notifierEntreprise(ligne.entreprise.id, "factures", {
      type: jalon < 0 ? "FACTURE_ECHEANCE" : "FACTURE_EN_RETARD",
      titre:
        jalon < 0
          ? `Facture ${ligne.numeroFacture} à échéance dans ${Math.abs(jalon)} jours`
          : `Facture ${ligne.numeroFacture} en retard de ${jalon} jour${jalon > 1 ? "s" : ""}`,
      corps: null,
      lien: "/espace-pro/factures",
    });

    await journaliser({
      acteur: "systeme",
      action: "RELANCE_FACTURE_PRO",
      entite: "RendezVous",
      entiteId: ligne.id,
      details: `Jalon J${jalon >= 0 ? "+" : ""}${jalon} — ${envoi.envoye ? "envoyée" : `échec : ${envoi.erreur ?? "inconnu"}`}`,
    });
    if (envoi.envoye) envoyees.push({ facture: ligne.numeroFacture!, jalon });
  }
  return envoyees;
}

/**
 * Signale les contrats qui arrivent à terme.
 *
 * À J−60, J−30 et J−7 : le temps de renégocier, puis de relancer, puis de
 * s'inquiéter. Le client, lui, est prévenu à J−30 avec un bouton pour
 * renouveler — avant, c'est trop tôt pour qu'il y pense.
 */
export async function alerterFinsDeContrat(maintenant = new Date()) {
  const contrats = await db.contrat.findMany({
    where: { statut: { in: ["ACTIF", "EN_TEST"] }, dateFin: { not: null } },
    include: { entreprise: { select: { id: true, raisonSociale: true, demo: true } } },
  });

  const alertes: { societe: string; jours: number }[] = [];
  for (const contrat of contrats) {
    if (!contrat.dateFin || contrat.entreprise.demo) continue;
    const jours = joursAvantFin(contrat.dateFin, maintenant);
    if (jours === null || !JALONS_FIN_CONTRAT.includes(jours as (typeof JALONS_FIN_CONTRAT)[number])) continue;

    await emailFinContratProche({
      entrepriseId: contrat.entreprise.id,
      raisonSociale: contrat.entreprise.raisonSociale,
      dateFin: contrat.dateFin,
      jours,
    });
    if (jours <= 30) {
      await notifierEntreprise(contrat.entreprise.id, "contrat", {
        type: "FIN_CONTRAT",
        titre: `Votre contrat se termine dans ${jours} jours`,
        corps: contrat.tacitReconduction
          ? `Il se reconduit tacitement, sauf préavis de ${contrat.preavisJours} jours.`
          : "Parlons-en pour la suite.",
        lien: "/espace-pro/contrat",
      });
    }
    await journaliser({
      acteur: "systeme",
      action: "ALERTE_FIN_CONTRAT",
      entite: "Contrat",
      entiteId: contrat.id,
      details: `${contrat.entreprise.raisonSociale} — J−${jours}`,
    });
    alertes.push({ societe: contrat.entreprise.raisonSociale, jours });
  }
  return alertes;
}

/**
 * Envoie les relevés du mois écoulé, le premier du mois.
 *
 * Au responsable ET au comptable : c'est lui qui rapproche, et lui faire
 * réclamer le relevé chaque mois est exactement le genre de friction qui
 * fait préférer un concurrent.
 */
export async function envoyerRelevesMensuels(maintenant = new Date()) {
  const debutCeMois = debutMoisParis(maintenant);
  // Le dernier jour du mois précédent, donc son mois.
  const mois = moisParis(new Date(debutCeMois.getTime() - 86400000));

  const entreprises = await db.entreprise.findMany({
    where: { demo: false, contrats: { some: { releveMensuel: true } } },
    select: { id: true, raisonSociale: true, emailFacturation: true },
  });

  const envoyes: string[] = [];
  for (const entreprise of entreprises) {
    const releve = await releveDuMois(entreprise.id, mois);
    // Un mois sans prestation ne mérite pas de relevé : un document vide
    // dans une boîte aux lettres, c'est du bruit.
    if (!releve || releve.lignes.length === 0) continue;

    // Les comptables invités reçoivent le même relevé que la société.
    const comptables = await db.utilisateur.findMany({
      where: { entrepriseId: entreprise.id, actif: true, role: "PRO_COMPTABLE", notificationsEmail: true },
      select: { email: true },
    });
    const destinataires = [...new Set([entreprise.emailFacturation, ...comptables.map((c) => c.email)])].filter(
      (adresse): adresse is string => Boolean(adresse)
    );

    for (const destinataire of destinataires) {
      await emailReleveMensuel({
        destinataire,
        entrepriseId: entreprise.id,
        raisonSociale: entreprise.raisonSociale,
        libelleMois: releve.libelle,
        nbVehicules: releve.lignes.length,
        totalHt: releve.totalHt,
        totalTtc: releve.totalTtc,
        resteDu: releve.resteDu,
      });
    }

    await notifierEntreprise(entreprise.id, "factures", {
      type: "RELEVE_MENSUEL",
      titre: `Relevé de ${releve.libelle}`,
      corps: `${releve.lignes.length} véhicule(s), ${releve.totalHt.toFixed(2)} € HT.`,
      lien: "/espace-pro/factures",
    });
    await journaliser({
      acteur: "systeme",
      action: "RELEVE_MENSUEL",
      entite: "Entreprise",
      entiteId: entreprise.id,
      details: `${mois} — ${destinataires.length} destinataire(s)`,
    });
    if (destinataires.length > 0) envoyes.push(entreprise.raisonSociale);
  }
  return { mois, envoyes };
}

/**
 * La passe de nuit complète.
 *
 * Les statuts d'abord : une facture passée « en retard » pendant la nuit
 * doit l'être avant qu'on décide de relancer.
 */
export async function passeDeNuitPro(maintenant = new Date()) {
  const statuts = await rafraichirStatutsPaiement();
  const relances = await relancerFacturesDues(maintenant);
  const contrats = await alerterFinsDeContrat(maintenant);
  // Le relevé ne part que le premier du mois.
  const releves = jourParis(maintenant).endsWith("-01") ? await envoyerRelevesMensuels(maintenant) : null;
  return { statuts, relances: relances.length, contrats: contrats.length, releves, jalons: JALONS_RELANCE };
}
