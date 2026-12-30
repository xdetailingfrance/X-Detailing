/*
 * Cloisonnement de l'Espace Pro.
 *
 * C'est le point non négociable du cahier des charges : une société ne voit
 * jamais rien d'une autre. Ces tests ne vérifient pas que des boutons sont
 * cachés — ils vérifient que le SERVEUR ne rend rien, même quand on lui
 * demande explicitement l'identifiant du voisin.
 *
 * DATABASE_URL doit désigner une base dont le nom contient « test ».
 */
import { before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { table } from "@/lib/connexion";
import { db } from "@/lib/db";
import { dateParis, decalerJour, jourParis, jourSemaineParis } from "@/lib/heure";
import { semerCatalogue } from "../prisma/catalogue";
import {
  contexteDepuisSession,
  contratApplicable,
  entrepriseDuContexte,
  facturesDeLEntreprise,
  rendezVousDeLEntreprise,
  rendezVousPro,
  sitesDeLEntreprise,
  vehiculesDeLEntreprise,
  type ContextePro,
} from "@/lib/espacePro";
import { calculerPrixPro, corrigerMontantPro, creerReservationPro } from "@/lib/reservationPro";
import { creerRendezVous, trouverRendezVous } from "@/lib/rendezVous";
import { creneauxDisponibles } from "@/lib/disponibilites";
import {
  accepterInvitation,
  archiverEntreprise,
  contresignerContrat,
  creerEntreprise,
  creerInvitation,
  listerEntreprises,
  supprimerEntreprise,
  creerVersionContrat,
  enregistrerPaiement,
  modifierSite,
  remplacerGrille,
  retirerSite,
} from "@/lib/entreprises";
import { clausesDepuisTexte, redigerClauses } from "@/lib/clausesContrat";
import { aLaPermissionPro, permissionProRequise } from "@/lib/permissions";
import { refusDeReservation, statutPaiement, ventilerHt } from "@/lib/pro";
import { appliquerActionWorkflow } from "@/lib/workflow";
import { releveDuMois } from "@/lib/relevePro";
import type { SessionPayload } from "@/lib/auth";

if (!/test/.test(process.env.DATABASE_URL ?? "")) {
  throw new Error("Les tests exigent une base de test : DATABASE_URL doit contenir « test ».");
}

const TABLES = [
  "JournalAudit",
  "NotificationPro",
  "PaiementFacture",
  "Invitation",
  "TarifContrat",
  "SupplementContrat",
  "Contrat",
  "RendezVousOption",
  "RendezVous",
  "Vehicule",
  "Adresse",
  "Entreprise",
  "Client",
  "Utilisateur",
  "Operateur",
  "PlageReserveePro",
  "Compteur",
];

async function viderDonnees() {
  await db.$executeRawUnsafe(`TRUNCATE ${TABLES.map(table).join(", ")} CASCADE`);
}

/**
 * Un jour de semaine assez proche pour tenir dans l'horizon du contrat, et
 * assez loin pour respecter le délai minimum.
 *
 * Samedi et dimanche sont écartés : ils n'ont pas les mêmes heures de
 * départ, et un test qui tomberait dessus un jour sur sept échouerait sans
 * que rien n'ait changé dans le code.
 */
function jourOuvre(decalage = 10) {
  let jour = decalerJour(jourParis(new Date()), decalage);
  while ([0, 6].includes(jourSemaineParis(dateParis(jour, "12:00")))) jour = decalerJour(jour, 1);
  return jour;
}

/**
 * Le jour ouvré qui suit celui-ci, strictement.
 *
 * Demander « dix jours plus tard » puis « onze jours plus tard » ne donne
 * pas deux jours : quand les deux tombent sur le week-end, ils glissent sur
 * le même lundi, et le second véhicule se cogne au créneau du premier.
 */
function jourOuvreApres(jour: string) {
  let suivant = decalerJour(jour, 1);
  while ([0, 6].includes(jourSemaineParis(dateParis(suivant, "12:00")))) suivant = decalerJour(suivant, 1);
  return suivant;
}

/** Les heures de départ réelles de X Detailing, en semaine. */
const MATIN = "08:30";
const MIDI = "11:30";
const APRES_MIDI = "15:00";

/** Un opérateur actif : sans lui, aucun créneau n'est jamais libre. */
async function operateur() {
  return db.operateur.create({
    data: { prenom: "Test", nom: "Opérateur", telephone: "0600000001" },
  });
}

type SocieteDeTest = {
  entrepriseId: string;
  clientId: string;
  siteId: string;
  contratId: string;
  packId: string;
  session: SessionPayload;
  ctx: ContextePro;
};

/**
 * Une société complète : fiche, site, contrat actif, grille et un compte.
 *
 * Deux sociétés indépendantes sont nécessaires pour tester le
 * cloisonnement ; les construire ici évite de le faire deux fois par test.
 */
async function societe(nom: string, siret: string, prixHt: number): Promise<SocieteDeTest> {
  const creation = await creerEntreprise(
    { siret, raisonSociale: nom, emailFacturation: `facturation@${siret}.test`, statut: "ACTIVE" },
    "tests"
  );
  assert.equal(creation.ok, true);
  const entrepriseId = creation.ok ? creation.valeur.id : "";

  const entreprise = await db.entreprise.findUniqueOrThrow({ where: { id: entrepriseId } });
  const site = await db.adresse.create({
    data: {
      clientId: entreprise.clientId,
      libelle: `Site ${nom}`,
      adresse: "1 avenue des Essais",
      ville: "Bordeaux",
      codePostal: "33000",
    },
  });

  const pack = await db.pack.findFirstOrThrow({ orderBy: { dureeMinMinutes: "asc" } });
  const contrat = await creerVersionContrat(
    entrepriseId,
    {
      dateDebut: jourParis(new Date()),
      dureeMois: 12,
      tacitReconduction: true,
      preavisJours: 30,
      exclusivite: false,
      remiseDureePourcent: 0,
      modeValidation: "AUTOMATIQUE",
      delaiMinHeures: 24,
      horizonJours: 60,
      annulationGratuiteHeures: 12,
      annulationPourcent: 0,
      releveMensuel: true,
      echeanceJours: 30,
      tauxTva: 0.2,
      volumeMensuel: null,
      tamponTrajetMinutes: 0,
      statut: "ACTIF",
    },
    "tests"
  );
  assert.equal(contrat.ok, true);
  const contratId = contrat.ok ? contrat.valeur.id : "";

  await remplacerGrille(contratId, [
    { packId: pack.id, categorie: null, prixHt, dureeMinutes: 120 },
  ]);

  const compte = await db.utilisateur.create({
    data: {
      email: `responsable@${siret}.test`,
      passwordHash: "x",
      role: "PRO_RESPONSABLE",
      entrepriseId,
    },
  });

  const session: SessionPayload = {
    sub: compte.id,
    role: "PRO_RESPONSABLE",
    operateurId: null,
    email: compte.email,
    entrepriseId,
  };
  const ctx = contexteDepuisSession(session);
  assert.ok(ctx);

  return { entrepriseId, clientId: entreprise.clientId, siteId: site.id, contratId, packId: pack.id, session, ctx };
}

before(async () => {
  await viderDonnees();
  await semerCatalogue(db);
});

beforeEach(async () => {
  await viderDonnees();
  await semerCatalogue(db);
  await operateur();
});

test("l'identifiant d'entreprise envoyé par le navigateur est ignoré pour un compte pro", () => {
  const session: SessionPayload = {
    sub: "u1",
    role: "PRO_RESPONSABLE",
    operateurId: null,
    email: "a@test",
    entrepriseId: "societe-A",
  };
  // Le paramètre est celui qu'un navigateur bricolé enverrait.
  const ctx = contexteDepuisSession(session, "societe-B");
  assert.equal(ctx?.entrepriseId, "societe-A");
  assert.equal(ctx?.lectureSeule, false);
});

test("un compte pro sans entreprise en session n'obtient aucun contexte", () => {
  const ctx = contexteDepuisSession({
    sub: "u1",
    role: "PRO_UTILISATEUR",
    operateurId: null,
    email: "a@test",
    entrepriseId: null,
  });
  assert.equal(ctx, null);
});

test("la direction n'ouvre un espace qu'en lecture seule, et seulement si elle le demande", () => {
  const direction: SessionPayload = { sub: "d1", role: "OWNER", operateurId: null, email: "mathieu@test" };
  assert.equal(contexteDepuisSession(direction), null);
  const apercu = contexteDepuisSession(direction, "societe-A");
  assert.equal(apercu?.role, "DIRECTION");
  assert.equal(apercu?.lectureSeule, true);
});

test("un opérateur n'obtient jamais de contexte professionnel", () => {
  const ctx = contexteDepuisSession(
    { sub: "o1", role: "OPERATEUR", operateurId: "op1", email: "op@test" },
    "societe-A"
  );
  assert.equal(ctx, null);
});

test("le comptable n'atteint pas le planning, le responsable si", () => {
  assert.equal(aLaPermissionPro("PRO_COMPTABLE", "planning"), false);
  assert.equal(aLaPermissionPro("PRO_COMPTABLE", "reserver"), false);
  assert.equal(aLaPermissionPro("PRO_COMPTABLE", "factures"), true);
  assert.equal(aLaPermissionPro("PRO_RESPONSABLE", "planning"), true);
  assert.equal(aLaPermissionPro("PRO_UTILISATEUR", "equipe"), false);
  // Et les chemins eux-mêmes exigent bien la permission correspondante.
  assert.equal(permissionProRequise("/espace-pro/planning"), "planning");
  assert.equal(permissionProRequise("/api/pro/reservations"), "reserver");
  assert.equal(permissionProRequise("/espace-pro/factures"), "factures");
});

test("le prix vient du contrat, et la ventilation tombe juste", async () => {
  const a = await societe("Garage A", "11111111111111", 110);
  const contrat = await contratApplicable(a.entrepriseId);
  assert.ok(contrat);
  const prix = calculerPrixPro(contrat, a.packId, "BERLINE");
  assert.equal(prix.ok, true);
  if (!prix.ok) return;
  // L'exemple du cahier des charges : 110 € HT → 22 € de TVA → 132 € TTC.
  assert.equal(prix.valeur.ventilation.ht, 110);
  assert.equal(prix.valeur.ventilation.tva, 22);
  assert.equal(prix.valeur.ventilation.ttc, 132);
});

test("une prestation absente du contrat n'a pas de prix", async () => {
  const a = await societe("Garage A", "11111111111111", 110);
  const contrat = await contratApplicable(a.entrepriseId);
  assert.ok(contrat);
  const autrePack = await db.pack.findFirstOrThrow({ where: { id: { not: a.packId } } });
  const prix = calculerPrixPro(contrat, autrePack.id, "BERLINE");
  assert.equal(prix.ok, false);
});

test("un rendez-vous d'une autre société est introuvable, pas interdit", async () => {
  const a = await societe("Garage A", "11111111111111", 110);
  const b = await societe("Garage B", "22222222222222", 90);

  const contratA = await contratApplicable(a.entrepriseId);
  const entrepriseA = await entrepriseDuContexte(a.ctx);
  assert.ok(contratA && entrepriseA);
  const pose = await creerReservationPro(a.ctx, entrepriseA, contratA, {
    jour: jourOuvre(),
    heure: MATIN,
    packId: a.packId,
    categorie: "BERLINE",
    plaque: "AA-123-AA",
    modele: "Juke",
    siteId: a.siteId,
  });
  assert.equal(pose.ok, true);
  if (!pose.ok) return;

  // La société A lit bien son rendez-vous.
  assert.ok(await rendezVousPro(a.ctx, pose.valeur.id));
  // La société B, avec le MÊME identifiant, n'obtient rien.
  assert.equal(await rendezVousPro(b.ctx, pose.valeur.id), null);
  // Et sa liste ne contient rien non plus.
  assert.equal((await rendezVousDeLEntreprise(b.ctx)).length, 0);
  assert.equal((await rendezVousDeLEntreprise(a.ctx)).length, 1);
});

test("les véhicules et les factures ne traversent pas non plus", async () => {
  const a = await societe("Garage A", "11111111111111", 110);
  const b = await societe("Garage B", "22222222222222", 90);

  const contratA = await contratApplicable(a.entrepriseId);
  const entrepriseA = await entrepriseDuContexte(a.ctx);
  assert.ok(contratA && entrepriseA);
  const pose = await creerReservationPro(a.ctx, entrepriseA, contratA, {
    jour: jourOuvre(),
    heure: MATIN,
    packId: a.packId,
    categorie: "BERLINE",
    plaque: "BB-456-BB",
    siteId: a.siteId,
  });
  assert.equal(pose.ok, true);
  if (!pose.ok) return;

  assert.equal((await vehiculesDeLEntreprise(a.ctx)).length, 1);
  assert.equal((await vehiculesDeLEntreprise(b.ctx)).length, 0);

  // Clôture : la facture est émise dès « Terminer » pour un professionnel.
  const resultat = await appliquerActionWorkflow(pose.valeur, { type: "TERMINER_PRESTATION" });
  assert.equal(resultat.ok, true);
  const facture = await db.rendezVous.findUniqueOrThrow({ where: { id: pose.valeur.id } });
  assert.ok(facture.numeroFacture, "la facture doit être émise à la fin de la prestation");
  assert.ok(facture.dateEcheance, "l'échéance doit être posée");
  assert.equal(facture.statutPaiement, "A_PAYER");

  assert.equal((await facturesDeLEntreprise(a.ctx)).length, 1);
  assert.equal((await facturesDeLEntreprise(b.ctx)).length, 0);
});

test("quatre véhicules à 110 € HT font 440 € HT et 528 € TTC, et le règlement se déduit", async () => {
  const a = await societe("Garage A", "11111111111111", 110);
  const contratA = await contratApplicable(a.entrepriseId);
  const entrepriseA = await entrepriseDuContexte(a.ctx);
  assert.ok(contratA && entrepriseA);

  // Trois départs par jour de semaine : les quatre véhicules tiennent sur
  // deux jours, comme dans la vraie vie.
  const premierJour = jourOuvre();
  const creneaux: [string, string, string][] = [
    [premierJour, MATIN, "AA-001-AA"],
    [premierJour, MIDI, "AA-002-AA"],
    [premierJour, APRES_MIDI, "AA-003-AA"],
    [jourOuvreApres(premierJour), MATIN, "AA-004-AA"],
  ];
  const poses = [];
  for (const [jour, heure, plaque] of creneaux) {
    const pose = await creerReservationPro(a.ctx, entrepriseA, contratA, {
      jour,
      heure,
      packId: a.packId,
      categorie: "BERLINE",
      plaque,
      siteId: a.siteId,
    });
    assert.equal(pose.ok, true, `véhicule ${plaque} : ${pose.ok ? "" : pose.erreur}`);
    if (pose.ok) poses.push(pose.valeur);
  }
  assert.equal(poses.length, 4);

  // Chaque ligne porte son prix figé en trois montants.
  for (const rdv of poses) {
    assert.equal(Number(rdv.prixHt), 110);
    assert.equal(Number(rdv.montantTva), 22);
    assert.equal(Number(rdv.prixTotal), 132);
    // Aucun acompte : un professionnel règle à échéance.
    assert.equal(Number(rdv.acompte), 0);
  }

  // Le cumul du cahier des charges : 4 × 110 € HT = 440 € HT / 528 € TTC.
  const total = ventilerHt(
    poses.reduce((somme, rdv) => somme + Number(rdv.prixHt), 0),
    0.2
  );
  assert.equal(total.ht, 440);
  assert.equal(total.ttc, 528);

  // Une facture émise puis réglée pour moitié : le reste dû suit.
  const resultat = await appliquerActionWorkflow(poses[0], { type: "TERMINER_PRESTATION" });
  assert.equal(resultat.ok, true);
  const paiement = await enregistrerPaiement(poses[0].id, 66, jourParis(new Date()), "VIREMENT", null, "tests");
  assert.equal(paiement.ok, true);
  if (!paiement.ok) return;
  assert.equal(paiement.valeur.reste, 66);
  const apres = await db.rendezVous.findUniqueOrThrow({ where: { id: poses[0].id } });
  assert.equal(apres.statutPaiement, "PARTIEL");
});

test("un particulier et un pro ne peuvent pas prendre le même créneau", async () => {
  const a = await societe("Garage A", "11111111111111", 110);
  const contratA = await contratApplicable(a.entrepriseId);
  const entrepriseA = await entrepriseDuContexte(a.ctx);
  assert.ok(contratA && entrepriseA);

  const jour = jourOuvre();

  // Un particulier prend le créneau du matin.
  const particulier = await db.client.create({
    data: {
      prenom: "Camille",
      nom: "Martin",
      telephone: "0612345678",
      adresses: { create: { adresse: "Place de la Bourse", ville: "Bordeaux" } },
      vehicules: { create: { categorie: "BERLINE" } },
    },
    include: { adresses: true, vehicules: true },
  });
  await creerRendezVous({
    clientId: particulier.id,
    vehiculeId: particulier.vehicules[0].id,
    adresseId: particulier.adresses[0].id,
    packId: a.packId,
    dateHeure: dateParis(jour, MATIN),
  });

  // Le pro ne peut plus l'avoir : c'est le même agenda, et le serveur
  // revérifie sous verrou avant d'écrire.
  const refuse = await creerReservationPro(a.ctx, entrepriseA, contratA, {
    jour,
    heure: MATIN,
    packId: a.packId,
    categorie: "BERLINE",
    plaque: "CC-789-CC",
    siteId: a.siteId,
  });
  assert.equal(refuse.ok, false);

  // Et dans l'autre sens : le pro prend l'après-midi, le particulier ne le
  // voit plus proposé.
  const pose = await creerReservationPro(a.ctx, entrepriseA, contratA, {
    jour,
    heure: APRES_MIDI,
    packId: a.packId,
    categorie: "BERLINE",
    plaque: "DD-012-DD",
    siteId: a.siteId,
  });
  assert.equal(pose.ok, true);
  const libres = await creneauxDisponibles(jour, 120);
  assert.equal(libres.includes(APRES_MIDI), false);
  assert.equal(libres.includes(MATIN), false);
});

test("un site d'intervention d'une autre société est refusé", async () => {
  const a = await societe("Garage A", "11111111111111", 110);
  const b = await societe("Garage B", "22222222222222", 90);
  const contratA = await contratApplicable(a.entrepriseId);
  const entrepriseA = await entrepriseDuContexte(a.ctx);
  assert.ok(contratA && entrepriseA);

  const pose = await creerReservationPro(a.ctx, entrepriseA, contratA, {
    jour: jourOuvre(),
    heure: MATIN,
    packId: a.packId,
    categorie: "BERLINE",
    plaque: "EE-345-EE",
    // Le site appartient à B : il ne doit pas servir à une prestation de A.
    siteId: b.siteId,
  });
  assert.equal(pose.ok, false);
});

test("le mode aperçu de la direction ne réserve rien", async () => {
  const a = await societe("Garage A", "11111111111111", 110);
  const contratA = await contratApplicable(a.entrepriseId);
  const entrepriseA = await entrepriseDuContexte(a.ctx);
  assert.ok(contratA && entrepriseA);

  const apercu = contexteDepuisSession(
    { sub: "d1", role: "OWNER", operateurId: null, email: "mathieu@test" },
    a.entrepriseId
  );
  assert.ok(apercu);
  const pose = await creerReservationPro(apercu, entrepriseA, contratA, {
    jour: jourOuvre(),
    heure: MATIN,
    packId: a.packId,
    categorie: "BERLINE",
    plaque: "FF-678-FF",
    siteId: a.siteId,
  });
  assert.equal(pose.ok, false);
});

test("un contrat suspendu laisse voir les factures mais interdit de réserver", async () => {
  const a = await societe("Garage A", "11111111111111", 110);
  await db.contrat.update({ where: { id: a.contratId }, data: { statut: "SUSPENDU" } });
  assert.equal(await contratApplicable(a.entrepriseId), null);

  const entreprise = await db.entreprise.findUniqueOrThrow({ where: { id: a.entrepriseId } });
  const refus = refusDeReservation(
    { statut: entreprise.statut },
    null,
    dateParis(jourOuvre(), MATIN)
  );
  assert.equal(refus, "CONTRAT_ABSENT");
});

test("le délai minimum et l'horizon du contrat sont opposables", async () => {
  const regles = {
    statut: "ACTIF" as const,
    dateFin: null,
    finTest: null,
    modeValidation: "AUTOMATIQUE" as const,
    delaiMinHeures: 24,
    horizonJours: 21,
    annulationGratuiteHeures: 12,
    annulationPourcent: 0,
    echeanceJours: 30,
    tauxTva: 0.2,
    remiseDureePourcent: 0,
  };
  const maintenant = new Date("2026-12-14T09:00:00.000Z");
  assert.equal(
    refusDeReservation({ statut: "ACTIVE" }, regles, new Date("2026-12-14T20:00:00.000Z"), maintenant),
    "DELAI_TROP_COURT"
  );
  assert.equal(
    refusDeReservation({ statut: "ACTIVE" }, regles, new Date("2027-03-01T09:00:00.000Z"), maintenant),
    "HORIZON_DEPASSE"
  );
  assert.equal(
    refusDeReservation({ statut: "ACTIVE" }, regles, new Date("2026-12-20T09:00:00.000Z"), maintenant),
    null
  );
});

test("le statut de paiement se déduit, il ne se saisit pas", () => {
  const echeance = new Date("2026-12-10T00:00:00.000Z");
  const maintenant = new Date("2026-12-14T00:00:00.000Z");
  assert.equal(statutPaiement(132, 0, echeance, maintenant), "EN_RETARD");
  // Partiellement réglée ET échue : c'est un retard, pas un paiement en
  // cours — c'est le montant dû en retard qui intéresse la direction.
  assert.equal(statutPaiement(132, 66, echeance, maintenant), "EN_RETARD");
  assert.equal(statutPaiement(132, 66, new Date("2027-01-10T00:00:00.000Z"), maintenant), "PARTIEL");
  assert.equal(statutPaiement(132, 132, echeance, maintenant), "PAYEE");
  assert.equal(statutPaiement(132, 0, new Date("2027-01-10T00:00:00.000Z"), maintenant), "A_PAYER");
});

test("le relevé ne compte payé que ce qui est réellement rentré", async () => {
  const a = await societe("Relevé SAS", "55500000000001", 110);
  const contrat = await contratApplicable(a.entrepriseId);
  const entreprise = await entrepriseDuContexte(a.ctx);
  assert.ok(contrat && entreprise);
  const jour = jourOuvre(12);

  // Deux véhicules : le premier sera facturé puis réglé à moitié, le second
  // restera à venir, donc sans facture et sans dette.
  const premier = await creerReservationPro(a.ctx, entreprise, contrat, {
    jour,
    heure: MATIN,
    packId: a.packId,
    categorie: "BERLINE",
    plaque: "RL-001-AA",
    siteId: a.siteId,
  });
  const second = await creerReservationPro(a.ctx, entreprise, contrat, {
    jour,
    heure: MIDI,
    packId: a.packId,
    categorie: "BERLINE",
    plaque: "RL-002-AA",
    siteId: a.siteId,
  });
  assert.equal(premier.ok, true);
  assert.equal(second.ok, true);
  if (!premier.ok) return;

  // Le premier est terminé : la facture part avec son échéance.
  const rdv = await trouverRendezVous(premier.valeur.id);
  assert.ok(rdv);
  const fin = await appliquerActionWorkflow(rdv, { type: "TERMINER_PRESTATION" });
  assert.equal(fin.ok, true);
  const regle = await enregistrerPaiement(rdv.id, 66, jourParis(new Date()), "VIREMENT", null, "tests");
  assert.equal(regle.ok, true);

  const releve = await releveDuMois(a.entrepriseId, jour.slice(0, 7));
  assert.ok(releve);
  // Deux véhicules dans le mois, 220 € HT, mais 66 € seulement encaissés.
  assert.equal(releve.lignes.length, 2);
  assert.equal(releve.totalHt, 220);
  assert.equal(releve.paye, 66);
  // Le véhicule pas encore facturé ne doit rien : il ne gonfle ni la dette,
  // ni — c'était le défaut — la colonne « déjà payé ».
  assert.equal(releve.resteDu, 66);
});

test("un supplément professionnel s'entend HT, se justifie par une photo et reventile les trois montants", async () => {
  const a = await societe("Supplément SAS", "55500000000002", 110);
  const contrat = await contratApplicable(a.entrepriseId);
  const entreprise = await entrepriseDuContexte(a.ctx);
  assert.ok(contrat && entreprise);

  const pose = await creerReservationPro(a.ctx, entreprise, contrat, {
    jour: jourOuvre(13),
    heure: MATIN,
    packId: a.packId,
    categorie: "BERLINE",
    plaque: "SP-001-AA",
    siteId: a.siteId,
  });
  assert.equal(pose.ok, true);
  if (!pose.ok) return;

  const rdv = await trouverRendezVous(pose.valeur.id);
  assert.ok(rdv);

  // Sans photo au dossier, rien ne part : la société ne voit pas la
  // prestation, c'est l'image qui justifie l'écart au contrat.
  const refus = await corrigerMontantPro(rdv, 20, "Temps supplémentaire");
  assert.equal(refus.ok, false);

  rdv.photosApres = [{ cle: "apres/preuve", libelle: "Sièges", prisAt: new Date(), chemin: "prive/preuve.jpg" }];
  const accepte = await corrigerMontantPro(rdv, 20, "Temps supplémentaire");
  assert.equal(accepte.ok, true, accepte.ok ? "" : accepte.erreur);
  if (!accepte.ok) return;

  // 110 + 20 = 130 € HT, 26 € de TVA, 156 € TTC. Les trois tiennent
  // ensemble : une facture dont la TVA ne tombe pas juste se voit.
  assert.equal(accepte.valeur.ht, 130);
  assert.equal(accepte.valeur.tva, 26);
  assert.equal(accepte.valeur.ttc, 156);

  const relu = await trouverRendezVous(pose.valeur.id);
  assert.ok(relu);
  assert.equal(relu.prixHt, 130);
  assert.equal(relu.montantTva, 26);
  assert.equal(relu.prixTotal, 156);
});

/*
 * Les sites d'intervention : les deux côtés gèrent, aucun ne déborde.
 */

test("un pro ne modifie ni ne retire le site d'une autre société", async () => {
  const a = await societe("Alpha Sites", "11111111100099", 90);
  const b = await societe("Bravo Sites", "22222222200099", 120);

  const siteDeB = await db.adresse.findFirstOrThrow({
    where: { client: { entreprise: { id: b.entrepriseId } } },
  });

  // L'identifiant du site est exact, celui de la société ne l'est pas :
  // c'est exactement la manipulation qu'un utilisateur curieux tente.
  const modification = await modifierSite(a.entrepriseId, siteDeB.id, {
    adresse: "999 rue Détournée",
    ville: "Ailleurs",
  });
  assert.equal(modification.ok, false);

  const retrait = await retirerSite(a.entrepriseId, siteDeB.id);
  assert.equal(retrait.ok, false);

  // Et le site du voisin n'a pas bougé d'un caractère.
  const relu = await db.adresse.findUniqueOrThrow({ where: { id: siteDeB.id } });
  assert.equal(relu.adresse, siteDeB.adresse);
  assert.equal(relu.actif, true);
});

test("un site qui porte des rendez-vous est archivé, pas effacé", async () => {
  const a = await societe("Charlie Sites", "33333333300099", 90);
  const op = await operateur();
  const site = await db.adresse.findFirstOrThrow({
    where: { client: { entreprise: { id: a.entrepriseId } } },
  });

  const contrat = await contratApplicable(a.entrepriseId);
  const entreprise = await entrepriseDuContexte(a.ctx);
  assert.ok(contrat && entreprise);
  await creerReservationPro(a.ctx, entreprise, contrat, {
    jour: jourOuvre(),
    heure: MATIN,
    packId: a.packId,
    categorie: "BERLINE",
    plaque: "AA-111-AA",
    modele: "Clio",
    siteId: site.id,
  });

  const retrait = await retirerSite(a.entrepriseId, site.id);
  assert.equal(retrait.ok, true);
  assert.equal(retrait.ok && retrait.valeur.archive, true);

  // L'adresse existe toujours — le rendez-vous doit pouvoir dire où il a
  // eu lieu — mais elle ne se propose plus à la réservation.
  const relu = await db.adresse.findUniqueOrThrow({ where: { id: site.id } });
  assert.equal(relu.actif, false);
  const proposes = await sitesDeLEntreprise(a.ctx);
  assert.equal(proposes.length, 0);
  assert.ok(op);
});

test("un site jamais utilisé disparaît vraiment", async () => {
  const a = await societe("Delta Sites", "44444444400099", 90);
  const site = await db.adresse.findFirstOrThrow({
    where: { client: { entreprise: { id: a.entrepriseId } } },
  });

  const retrait = await retirerSite(a.entrepriseId, site.id);
  assert.equal(retrait.ok, true);
  assert.equal(retrait.ok && retrait.valeur.archive, false);
  assert.equal(await db.adresse.count({ where: { id: site.id } }), 0);
});

/*
 * Le retrait d'une société : les accès tombent, la comptabilité reste.
 */

test("retirer une société révoque ses accès et conserve ses factures", async () => {
  const a = await societe("Echo Retrait", "55555555500099", 90);
  await operateur();
  const site = await db.adresse.findFirstOrThrow({
    where: { client: { entreprise: { id: a.entrepriseId } } },
  });

  const contrat = await contratApplicable(a.entrepriseId);
  const entreprise = await entrepriseDuContexte(a.ctx);
  assert.ok(contrat && entreprise);
  const reservation = await creerReservationPro(a.ctx, entreprise, contrat, {
    jour: jourOuvre(),
    heure: MATIN,
    packId: a.packId,
    categorie: "BERLINE",
    plaque: "BB-222-BB",
    modele: "Kangoo",
    siteId: site.id,
  });
  assert.equal(reservation.ok, true);
  const rdvId = reservation.ok ? reservation.valeur.id : "";
  // Une facture émise : c'est elle qui doit survivre au retrait.
  await db.rendezVous.update({
    where: { id: rdvId },
    data: { numeroFacture: "PRO-TEST-0001", statut: "TERMINE" },
  });

  const retrait = await archiverEntreprise(a.entrepriseId, "tests");
  assert.equal(retrait.ok, true);
  assert.equal(retrait.ok && retrait.valeur.facturesConservees, 1);

  // La facture est intacte.
  const facture = await db.rendezVous.findUniqueOrThrow({ where: { id: rdvId } });
  assert.equal(facture.numeroFacture, "PRO-TEST-0001");
  assert.equal(facture.entrepriseId, a.entrepriseId);

  // Les comptes ne se connectent plus.
  const actifs = await db.utilisateur.count({ where: { entrepriseId: a.entrepriseId, actif: true } });
  assert.equal(actifs, 0);

  // Et même avec une session encore valide, l'espace ne s'ouvre plus.
  assert.equal(await entrepriseDuContexte(a.ctx), null);

  // Retirer deux fois ne passe pas.
  assert.equal((await archiverEntreprise(a.entrepriseId, "tests")).ok, false);
});

/*
 * Les clauses : écrites une fois, figées pour toujours.
 */

test("le texte des clauses est figé sur le contrat à son établissement", async () => {
  const a = await societe("Foxtrot Clauses", "66666666600099", 90);
  const contrat = await db.contrat.findFirstOrThrow({
    where: { entrepriseId: a.entrepriseId },
    orderBy: { version: "desc" },
  });

  // Le contrat porte son propre texte, pas une référence au modèle.
  assert.ok(contrat.clausesJuridiques && contrat.clausesJuridiques.length > 0);
  assert.match(contrat.clausesJuridiques, /## Confidentialité/);
  assert.match(contrat.clausesJuridiques, /## Non-contournement/);

  // Et ce texte se relit tel quel : ce que le PDF imprimera.
  const relues = clausesDepuisTexte(contrat.clausesJuridiques);
  assert.ok(relues.length >= 5);
  assert.ok(relues.every((c) => c.titre.length > 0 && c.alineas.length > 0));

  // Une clause pénale non convenue ne s'invente pas.
  assert.equal(
    relues.some((c) => c.titre.startsWith("Pénalités")),
    false
  );
});

test("la clause pénale n'apparaît que si un montant a été convenu", async () => {
  const avec = redigerClauses({
    prestataire: "X Detailing",
    client: "Essai",
    exclusivite: false,
    preavisJours: 30,
    confidentialiteMois: 24,
    nonSollicitationMois: 12,
    penaliteForfaitaire: 2000,
    echeanceJours: 30,
  });
  const penale = avec.find((c) => c.titre.startsWith("Pénalités"));
  assert.ok(penale);
  // Les trois mentions sans lesquelles elle se fait écarter en justice.
  const texte = penale.alineas.join(" ");
  assert.match(texte, /1231-5/);
  assert.match(texte, /mise en demeure/);
  assert.match(texte, /2000,00/);

  const sans = redigerClauses({
    prestataire: "X Detailing",
    client: "Essai",
    exclusivite: false,
    preavisJours: 30,
    confidentialiteMois: 24,
    nonSollicitationMois: 12,
    penaliteForfaitaire: null,
    echeanceJours: 30,
  });
  assert.equal(
    sans.some((c) => c.titre.startsWith("Pénalités")),
    false
  );
});

test("l'exclusivité ne se rédige pas quand elle n'est pas convenue", async () => {
  const clauses = redigerClauses({
    prestataire: "X Detailing",
    client: "Essai",
    exclusivite: false,
    preavisJours: 30,
    confidentialiteMois: 24,
    nonSollicitationMois: 12,
    echeanceJours: 30,
  });
  assert.equal(
    clauses.some((c) => c.titre.startsWith("Exclusivité")),
    false
  );

  // Convenue, elle est bornée au terme : une exclusivité perpétuelle
  // n'est pas défendable.
  const avec = redigerClauses({
    prestataire: "X Detailing",
    client: "Essai",
    exclusivite: true,
    dureeMois: 12,
    preavisJours: 30,
    confidentialiteMois: 24,
    nonSollicitationMois: 12,
    echeanceJours: 30,
  });
  const exclusivite = avec.find((c) => c.titre.startsWith("Exclusivité"));
  assert.ok(exclusivite);
  assert.match(exclusivite.alineas.join(" "), /prend fin de plein droit au terme/);
});

test("la contresignature n'achève le contrat que si le client a signé", async () => {
  const a = await societe("Golf Signature", "77777777700099", 90);
  const contrat = await db.contrat.findFirstOrThrow({
    where: { entrepriseId: a.entrepriseId },
    orderBy: { version: "desc" },
  });

  const signature = "data:image/png;base64,iVBORw0KGgo=";
  const seul = await contresignerContrat(contrat.id, "Mathieu Caumeil, président", signature);
  assert.equal(seul.ok, true);
  assert.equal(seul.ok && seul.valeur.complet, false);

  await db.contrat.update({
    where: { id: contrat.id },
    data: { signeLe: new Date(), signataire: "Sandra, gérante", signatureDataUrl: signature },
  });
  const complet = await contresignerContrat(contrat.id, "Mathieu Caumeil, président", signature);
  assert.equal(complet.ok && complet.valeur.complet, true);

  // Une signature qui n'est pas une image n'est pas une signature.
  assert.equal((await contresignerContrat(contrat.id, "Quelqu'un", "pas-une-image")).ok, false);
  // Ni un signataire anonyme.
  assert.equal((await contresignerContrat(contrat.id, "X", signature)).ok, false);
});

/*
 * L'effacement, et le retour d'une société partie.
 */

test("une société sans aucune trace s'efface vraiment", async () => {
  const a = await societe("Hotel Efface", "88888888800099", 90);
  const avant = await db.entreprise.findUniqueOrThrow({ where: { id: a.entrepriseId } });

  const efface = await supprimerEntreprise(a.entrepriseId);
  assert.equal(efface.ok, true);
  assert.equal(efface.ok && efface.valeur.siret, "88888888800099");

  // Plus rien : ni la société, ni sa fiche client, ni ce qui en dépendait.
  assert.equal(await db.entreprise.count({ where: { id: a.entrepriseId } }), 0);
  assert.equal(await db.client.count({ where: { id: avant.clientId } }), 0);
  assert.equal(await db.contrat.count({ where: { entrepriseId: a.entrepriseId } }), 0);
  assert.equal(await db.utilisateur.count({ where: { entrepriseId: a.entrepriseId } }), 0);
  assert.equal(await db.adresse.count({ where: { clientId: avant.clientId } }), 0);

  // Le SIRET est libre : la société peut revenir de zéro.
  const retour = await creerEntreprise(
    { siret: "88888888800099", raisonSociale: "Hotel Efface", statut: "EN_ATTENTE" },
    "tests"
  );
  assert.equal(retour.ok, true);
  assert.equal(retour.ok && retour.valeur.reouverte, false);
});

test("un rendez-vous jamais facturé part avec la société", async () => {
  const a = await societe("India Essai", "12121212100099", 90);
  const siteEssai = await db.adresse.findFirstOrThrow({
    where: { client: { entreprise: { id: a.entrepriseId } } },
  });
  const contratEssai = await contratApplicable(a.entrepriseId);
  const entrepriseEssai = await entrepriseDuContexte(a.ctx);
  assert.ok(contratEssai && entrepriseEssai);
  assert.equal(
    (
      await creerReservationPro(a.ctx, entrepriseEssai, contratEssai, {
        jour: jourOuvre(),
        heure: MATIN,
        packId: a.packId,
        categorie: "BERLINE",
        plaque: "DD-444-DD",
        modele: "Kangoo",
        siteId: siteEssai.id,
      })
    ).ok,
    true
  );
  const avant = await db.entreprise.findUniqueOrThrow({ where: { id: a.entrepriseId } });

  // Aucune facture, aucun avoir, aucun acompte : rien à conserver. Le
  // rendez-vous d'essai ne doit pas enfermer la société dans la base.
  const efface = await supprimerEntreprise(a.entrepriseId);
  assert.equal(efface.ok, true);
  assert.equal(await db.rendezVous.count({ where: { entrepriseId: a.entrepriseId } }), 0);
  assert.equal(await db.entreprise.count({ where: { id: a.entrepriseId } }), 0);
  assert.equal(await db.client.count({ where: { id: avant.clientId } }), 0);
});

test("une facture émise refuse l'effacement", async () => {
  const a = await societe("India Pieces", "99999999900099", 90);
  const site = await db.adresse.findFirstOrThrow({
    where: { client: { entreprise: { id: a.entrepriseId } } },
  });
  const contrat = await contratApplicable(a.entrepriseId);
  const entreprise = await entrepriseDuContexte(a.ctx);
  assert.ok(contrat && entreprise);
  const pose = await creerReservationPro(a.ctx, entreprise, contrat, {
    jour: jourOuvre(),
    heure: MATIN,
    packId: a.packId,
    categorie: "BERLINE",
    plaque: "CC-333-CC",
    modele: "Partner",
    siteId: site.id,
  });
  assert.equal(pose.ok, true);
  const facture = await db.rendezVous.findFirstOrThrow({ where: { entrepriseId: a.entrepriseId } });
  await db.rendezVous.update({ where: { id: facture.id }, data: { numeroFacture: "PRO-TEST-0011" } });

  const efface = await supprimerEntreprise(a.entrepriseId);
  assert.equal(efface.ok, false);
  // Le refus nomme la pièce et dit quoi faire à la place.
  assert.match(efface.ok ? "" : efface.erreur, /1 facture/i);
  assert.match(efface.ok ? "" : efface.erreur, /retirez-la plutôt/i);

  // Et rien n'a bougé.
  assert.equal(await db.entreprise.count({ where: { id: a.entrepriseId } }), 1);
  assert.equal(await db.rendezVous.count({ where: { entrepriseId: a.entrepriseId } }), 1);
});

test("une société retirée qui redemande un espace retrouve sa fiche", async () => {
  const a = await societe("Juliett Retour", "10101010100099", 90);
  const site = await db.adresse.findFirstOrThrow({
    where: { client: { entreprise: { id: a.entrepriseId } } },
  });
  const contrat = await contratApplicable(a.entrepriseId);
  const entreprise = await entrepriseDuContexte(a.ctx);
  assert.ok(contrat && entreprise);
  const pose = await creerReservationPro(a.ctx, entreprise, contrat, {
    jour: jourOuvre(),
    heure: MATIN,
    packId: a.packId,
    categorie: "BERLINE",
    plaque: "DD-444-DD",
    modele: "Trafic",
    siteId: site.id,
  });
  assert.equal(pose.ok, true);
  const rdvId = pose.ok ? pose.valeur.id : "";
  await db.rendezVous.update({ where: { id: rdvId }, data: { numeroFacture: "PRO-TEST-0009" } });

  assert.equal((await archiverEntreprise(a.entrepriseId, "tests")).ok, true);

  // Elle revient par le formulaire public, avec le même SIRET.
  const retour = await creerEntreprise(
    {
      siret: "10101010100099",
      raisonSociale: "Juliett Retour",
      emailFacturation: "nouveau@juliett.test",
      demande: "On aimerait reprendre",
      statut: "EN_ATTENTE",
    },
    "demande publique"
  );
  assert.equal(retour.ok, true);
  // Pas une seconde fiche : la sienne.
  assert.equal(retour.ok && retour.valeur.id, a.entrepriseId);
  assert.equal(retour.ok && retour.valeur.reouverte, true);
  assert.equal(await db.entreprise.count({ where: { siret: "10101010100099" } }), 1);

  const relue = await db.entreprise.findUniqueOrThrow({ where: { id: a.entrepriseId } });
  assert.equal(relue.archiveeLe, null);
  assert.equal(relue.statut, "EN_ATTENTE");
  assert.equal(relue.emailFacturation, "nouveau@juliett.test");
  assert.equal(relue.demande, "On aimerait reprendre");

  // Son historique lui est toujours rattaché.
  const facture = await db.rendezVous.findUniqueOrThrow({ where: { id: rdvId } });
  assert.equal(facture.numeroFacture, "PRO-TEST-0009");
  assert.equal(facture.entrepriseId, a.entrepriseId);

  // Et elle réapparaît dans la liste courante, plus dans les retirées.
  assert.equal((await listerEntreprises({ archivees: true })).length, 0);
  assert.equal((await listerEntreprises()).some((e) => e.id === a.entrepriseId), true);
});

test("une invitation réveille le compte dormant au lieu de buter sur son adresse", async () => {
  const a = await societe("Kilo Compte", "12121212100099", 90);
  const compte = await db.utilisateur.findFirstOrThrow({ where: { entrepriseId: a.entrepriseId } });

  assert.equal((await archiverEntreprise(a.entrepriseId, "tests")).ok, true);
  assert.equal((await db.utilisateur.findUniqueOrThrow({ where: { id: compte.id } })).actif, false);

  // La société revient et la direction la réaccepte : l'invitation part sur
  // la même adresse que le compte endormi.
  await creerEntreprise(
    { siret: "12121212100099", raisonSociale: "Kilo Compte", statut: "EN_ATTENTE" },
    "demande publique"
  );
  const invitation = await creerInvitation(a.entrepriseId, compte.email, "PRO_RESPONSABLE", "tests");
  assert.equal(invitation.ok, true);
  if (!invitation.ok) return;

  const accepte = await accepterInvitation(invitation.valeur.jeton, "motdepasselong", "Sandra");
  assert.equal(accepte.ok, true);
  assert.equal(accepte.ok && accepte.valeur.id, compte.id);

  const relu = await db.utilisateur.findUniqueOrThrow({ where: { id: compte.id } });
  assert.equal(relu.actif, true);
  assert.notEqual(relu.passwordHash, compte.passwordHash);
  assert.equal(await db.utilisateur.count({ where: { email: compte.email } }), 1);
});

test("une invitation ne prend pas l'adresse d'une autre société", async () => {
  const a = await societe("Lima Une", "13131313100099", 90);
  const b = await societe("Mike Deux", "14141414100099", 120);
  const compteDeB = await db.utilisateur.findFirstOrThrow({ where: { entrepriseId: b.entrepriseId } });

  // Première barrière : l'invitation ne part même pas.
  const invitation = await creerInvitation(a.entrepriseId, compteDeB.email, "PRO_RESPONSABLE", "tests");
  assert.equal(invitation.ok, false);

  // Seconde barrière, si une invitation existait malgré tout : l'acceptation
  // refuse de déplacer un compte d'une société vers une autre.
  const jeton = "jeton-de-test-forge";
  await db.invitation.create({
    data: {
      entrepriseId: a.entrepriseId,
      email: compteDeB.email,
      role: "PRO_RESPONSABLE",
      jetonHash: createHash("sha256").update(jeton).digest("hex"),
      expireLe: new Date(Date.now() + 86400000),
      envoyeePar: "tests",
    },
  });
  const accepte = await accepterInvitation(jeton, "motdepasselong", "Pirate");
  assert.equal(accepte.ok, false);

  // Le compte du voisin n'a changé ni de société ni de mot de passe.
  const relu = await db.utilisateur.findUniqueOrThrow({ where: { id: compteDeB.id } });
  assert.equal(relu.entrepriseId, b.entrepriseId);
  assert.equal(relu.passwordHash, compteDeB.passwordHash);
  assert.equal(relu.actif, true);
});
