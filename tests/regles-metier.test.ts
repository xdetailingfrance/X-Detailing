// Règles métier vérifiées contre une vraie base PostgreSQL de test.
// DATABASE_URL doit désigner une base dont le nom contient « test » : elle
// est vidée entre les tests.
import { after, before, beforeEach, mock, test } from "node:test";
import assert from "node:assert/strict";
import { table } from "@/lib/connexion";
import { obstacleSuppressionClient } from "@/lib/clients";
import { factureParId, lignesFacture, reglement } from "@/lib/facturation";
import { genererFacturePdf, nomFichierFacture } from "@/lib/facturePdf";
import { ENTREPRISE, mentionsManquantes, ventilerTva } from "@/lib/entreprise";
import { DEPART, DISTANCE_MAX_TARIFEE, RAYON_PLAUSIBLE_KM, TRANCHES_DEPLACEMENT, dansLaZonePlausible, distanceMaxTarifee, fraisDeplacement, lireTranches } from "@/lib/deplacement";
import { assurerGeocodage } from "@/lib/clients";
import { db, ConflitDeVersion, enregistrerRdv, historiserRdv, versDevis } from "@/lib/db";
import {
  calculerPrix,
  conflitsOperateur,
  creerRendezVous,
  deplacerRendezVous,
  suppressionDefinitivePossible,
  trouverRendezVous,
} from "@/lib/rendezVous";
import { creneauxDisponibles, DELAI_MINIMUM_MINUTES } from "@/lib/disponibilites";
import { DUREE_BLOCAGE_MINUTES, enregistrerPaiement, enregistrerPaiementDevis, libererReservation, soldeDu } from "@/lib/paiement";
import { appliquerActionWorkflow, attribuerNumero, attribuerNumeroFacture } from "@/lib/workflow";
import { contrepasserFacture, etablirAvoir, totalAvoirs } from "@/lib/avoir";
import { lireReglages, tauxApplicable } from "@/lib/commission";
import { bornesMois, contenuDuMois, genererDossierMensuel } from "@/lib/comptabilite";
import { meilleurePromotion, mentionPromotion, etatPromotion, type ReglePromotion } from "@/lib/promotions";
import { indicateurs } from "@/lib/indicateurs";
import { etatSimple } from "@/lib/statutLisible";
import { appliquerAffectation, notifierAffectation } from "@/lib/rendezVous";
import { diagnostiquerAbsenceDeCandidat, evaluerCandidats } from "@/lib/affectation";
import { emailNouvelleReservation, emailOperateurEnRoute } from "@/lib/email";
import { attribuerAutomatiquement, operateursCouvrant } from "@/lib/attribution";
import { baremePour, secteurCouvrant } from "@/lib/bareme";
import { dateParis, decalerJour, jourParis, jourSemaineParis } from "@/lib/heure";
import { libellePhoto } from "@/lib/types";
import { prestationsPubliques } from "@/lib/prestationsPubliques";
import { semerCatalogue } from "../prisma/catalogue";
import { POST as reserver } from "@/app/api/reservation/route";
import { accepterDevis, convertirDevisEnRdv, resoudreCreneauSouhaite } from "@/lib/devis";
import { ajouterAjustement, retirerAjustement, totalAjustements } from "@/lib/rendezVous";
import { emailAcompteDevisPaye } from "@/lib/email";

if (!/test/.test(process.env.DATABASE_URL ?? "")) {
  throw new Error("Les tests exigent une base de test : DATABASE_URL doit contenir « test ».");
}

async function viderDonnees() {
  // Secteur en fait partie : les périmètres créés par un test fausseraient
  // l'attribution et les barèmes du suivant.
  const tables = ["JournalAudit", "Sms", "AffectationCandidat", "RendezVousOption", "Devis", "RendezVous", "Vehicule", "Adresse", "Client", "Utilisateur", "Avoir", "FactureFournisseur", "ExportComptable", "Operateur", "Secteur", "Promotion", "Compteur"];
  await db.$executeRawUnsafe(`TRUNCATE ${tables.map(table).join(", ")} CASCADE`);
}

// Prochain jour (à au moins 2 jours d'ici) dont le jour de la semaine à Paris est donné.
function prochain(jourSemaine: number) {
  let jour = decalerJour(jourParis(new Date()), 2);
  while (jourSemaineParis(dateParis(jour, "12:00")) !== jourSemaine) jour = decalerJour(jour, 1);
  return jour;
}

// Horaires laissés au défaut du schéma (08:30–18:00) : le jour où ils
// changent, les tests de créneaux suivent la réalité au lieu de figer
// l'ancienne journée.
async function operateur(id = "op-test") {
  return db.operateur.create({ data: { id, prenom: "Test", nom: "Opérateur", telephone: "0600000001" } });
}

async function clientAvecVehicule(categorie: "BERLINE" | "SUV" | "MONOSPACE" = "BERLINE") {
  return db.client.create({
    data: {
      prenom: "Camille",
      nom: "Martin",
      telephone: "0612345678",
      adresses: { create: { adresse: "Place de la Bourse", ville: "Bordeaux", latitude: 44.8412, longitude: -0.5696 } },
      vehicules: { create: { categorie } },
    },
    include: { adresses: true, vehicules: true },
  });
}

async function nouveauRdv(dateHeure = dateParis(prochain(1), "08:30"), optionIds: string[] = []) {
  const client = await clientAvecVehicule();
  const resultat = await creerRendezVous({
    clientId: client.id,
    vehiculeId: client.vehicules[0].id,
    adresseId: client.adresses[0].id,
    packId: "pack-concession",
    dateHeure,
    optionIds,
  });
  assert.ok(resultat.ok, !resultat.ok ? resultat.erreur : "");
  return resultat.valeur;
}

before(async () => {
  await semerCatalogue(db);
});
beforeEach(viderDonnees);
after(async () => {
  await viderDonnees();
  await db.$disconnect();
});

test("prix calculé côté serveur : prestation + options, quantités par siège", async () => {
  const prix = await calculerPrix("pack-concession", "BERLINE", ["option-poils-animaux", "option-shampoing-siege-bebe", "option-shampoing-siege-bebe"]);
  assert.ok(prix.ok);
  assert.equal(prix.valeur.prixTotal, 184);
  assert.equal(prix.valeur.acompte, 18.4);

   const trop = await calculerPrix("pack-concession", "BERLINE", Array(4).fill("option-shampoing-siege-bebe"));
   assert.equal(trop.ok, false);
   const inconnue = await calculerPrix("pack-concession", "BERLINE", ["option-inexistante"]);
   assert.equal(inconnue.ok, false);
  const sansTarif = await calculerPrix("pack-concession", "MONOSPACE", []);
  assert.equal(sansTarif.ok, false);
});

test("un RDV créé garde ses options, son prix figé et un historique", async () => {
  const rdv = await nouveauRdv(undefined, ["option-shampoing-siege-bebe", "option-shampoing-siege-bebe"]);
  assert.equal(rdv.prixTotal, 159);
  assert.equal(rdv.statut, "EN_ATTENTE");
  const options = await db.rendezVousOption.findMany({ where: { rendezVousId: rdv.id } });
  assert.equal(options.length, 1);
  assert.equal(options[0].quantite, 2);
  assert.equal(rdv.historique.length, 1);
});

test("verrou optimiste : une modification concurrente n'écrase rien", async () => {
  const rdv = await nouveauRdv();
  const copieA = (await trouverRendezVous(rdv.id))!;
  const copieB = (await trouverRendezVous(rdv.id))!;
  copieA.notes = "modifié par A";
  await enregistrerRdv(copieA);
  copieB.notes = "modifié par B";
  await assert.rejects(enregistrerRdv(copieB), ConflitDeVersion);
  assert.equal((await trouverRendezVous(rdv.id))!.notes, "modifié par A");
});

test("l'historique ne fait que s'allonger, même après un enregistrement", async () => {
  const rdv = await nouveauRdv();
  await historiserRdv(rdv, "premier ajout");
  const copie = (await trouverRendezVous(rdv.id))!;
  await historiserRdv({ id: rdv.id, historique: [] }, "ajout concurrent");
  copie.notes = "note";
  await enregistrerRdv(copie);
  const final = (await trouverRendezVous(rdv.id))!;
  assert.deepEqual(
    final.historique.map((h) => h.libelle),
    ["Rendez-vous créé.", "premier ajout", "ajout concurrent"]
  );
});

test("créneaux : un seul départ le dimanche, deux le samedi, créneau pris retiré", async () => {
  await operateur();
  // Le dimanche n'est plus fermé : une ouverture exceptionnelle, à 10 h, et
  // un seul rendez-vous — pas une journée de travail ordinaire.
  assert.deepEqual(await creneauxDisponibles(prochain(0), 70), ["10:00"]);
  assert.deepEqual(await creneauxDisponibles(prochain(6), 70), ["09:00", "12:00"]);
  const lundi = prochain(1);
  assert.deepEqual(await creneauxDisponibles(lundi, 70), ["08:30", "11:30", "15:00"]);
  await nouveauRdv(dateParis(lundi, "08:30"));
  assert.deepEqual(await creneauxDisponibles(lundi, 70), ["11:30", "15:00"]);
});

test("réservation en ligne : deux clients sur le même créneau, un seul l'obtient", async () => {
  await operateur();
  const jour = prochain(2);
  const demande = (telephone: string) =>
    reserver(
      new Request("http://localhost/api/reservation", {
        method: "POST",
        body: JSON.stringify({
          packId: "pack-concession",
          categorie: "BERLINE",
          optionIds: [],
          jour,
          heure: "11:30",
          prenom: "Client",
          nom: telephone,
          telephone,
          adresse: "1 rue de la République",
          ville: "Bordeaux",
        }),
      })
    );
  const reponses = await Promise.all([demande("0611111111"), demande("0622222222")]);
  assert.deepEqual(reponses.map((r) => r.status).sort(), [201, 409]);
  assert.equal(await db.rendezVous.count({ where: { statut: { not: "ANNULE" } } }), 1);
});

test("paiement Stripe enregistré une seule fois (retour client + webhook simultanés)", async () => {
  const rdv = await nouveauRdv();
  await db.rendezVous.update({ where: { id: rdv.id }, data: { acompteStatut: "EN_ATTENTE_PAIEMENT" } });
  await Promise.all([enregistrerPaiement(rdv.id, "cs_test_1"), enregistrerPaiement(rdv.id, "cs_test_1")]);
    const final = (await trouverRendezVous(rdv.id))!;
    assert.equal(final.acompteStatut, "PAYE");
    assert.equal(await db.sms.count({ where: { rendezVousId: rdv.id, motif: "CONFIRMATION_RDV" } }), 1);
    assert.equal(await db.journalAudit.count({ where: { entiteId: rdv.id, action: "ACOMPTE_PAYE" } }), 1);

  // Un RDV payé n'est jamais libéré par l'expiration du paiement.
  await libererReservation(rdv.id, "expiration");
  assert.notEqual((await trouverRendezVous(rdv.id))!.statut, "ANNULE");
});

test("workflow opérateur : photos et signatures obligatoires avant la clôture", async () => {
  const cree = await nouveauRdv();
  await db.rendezVous.update({ where: { id: cree.id }, data: { statut: "CONFIRME", version: { increment: 1 } }});
  const rdv = (await trouverRendezVous(cree.id))!;
  const faire = async (action: Parameters<typeof appliquerActionWorkflow>[1]) => appliquerActionWorkflow(rdv, action);
  const signature = "data:image/png;base64,AAAA";

    assert.ok((await faire({ type: "DEMARRER_ROUTE" })).ok);
    assert.ok((await faire({ type: "CONFIRMER_ARRIVEE" })).ok);
    assert.equal((await faire({ type: "PASSER_PHOTOS_AVANT" })).ok, false); // signature manquante
    assert.ok((await faire({ type: "SIGNATURE_CONTROLE", dataUrl: signature, degats: ["Jante abîmée"] })).ok);
    assert.ok((await faire({ type: "PASSER_PHOTOS_AVANT" })).ok);
    // Les photos ne conditionnent plus le passage : un opérateur bloqué
    // devant un client est un problème plus certain que l'absence de preuve
    // sur un litige éventuel.
    for (let i = 0; i < 3; i++) {
      assert.ok((await faire({ type: "PHOTO_AVANT", cle: `a${i}`, chemin: "x", libelle: "Coffre" })).ok);
    }
    assert.ok((await faire({ type: "PASSER_LAVAGE" })).ok);
    assert.ok((await faire({ type: "TERMINER_LAVAGE" })).ok);
    assert.ok((await faire({ type: "PHOTO_APRES", cle: "b0", chemin: "x" })).ok);
    assert.ok((await faire({ type: "SIGNATURE_FIN", dataUrl: signature })).ok);
    assert.ok((await faire({ type: "PASSER_PAIEMENT" })).ok);
    assert.ok((await faire({ type: "CHOISIR_MODE_PAIEMENT", mode: "CARTE" })).ok);
    // Une carte s'encaisse aussi sur place — Tap to Pay, terminal : aucun
    // lien n'est exigé. L'exiger obligeait l'opérateur à en envoyer un dont
    // personne n'avait besoin, juste pour débloquer le bouton.
    assert.ok((await faire({ type: "CONFIRMER_PAIEMENT" })).ok);

  const final = (await trouverRendezVous(cree.id))!;
  assert.equal(final.statut, "TERMINE");
  assert.match(final.numeroFacture ?? "", /^FACT-\d{4}-/);
  assert.equal(final.photosAvant.length, 3);
  assert.equal(final.photosApres.length, 1);
  // Ce que le client a signé à l'arrivée reste au dossier, daté.
  assert.deepEqual(final.degatsConstates, ["Jante abîmée"]);
  assert.ok(final.historique.some((h) => h.libelle.includes("Jante abîmée")));
});

test("décalage : la journée va jusqu'à 18h, donc le départ de 15h reste ouvert pour 3 h", async () => {
  await operateur();
  const lundi = prochain(1);
  // 15h + 3 h = 18h pile : le créneau n'existe que si la journée finit à 18h.
  assert.ok((await creneauxDisponibles(lundi, 180)).includes("15:00"));
  await db.operateur.update({ where: { id: "op-test" }, data: { heureFin: "17:30" } });
  assert.ok(!(await creneauxDisponibles(lundi, 180)).includes("15:00"));
});

test("décalage : le chevauchement avec la tournée de l'opérateur est détecté", async () => {
  const op = await operateur();
  const lundi = prochain(1);
  const matin = await nouveauRdv(dateParis(lundi, "08:30"));
  const apresMidi = await nouveauRdv(dateParis(lundi, "15:00"));
  for (const r of [matin, apresMidi]) {
    await db.rendezVous.update({ where: { id: r.id }, data: { operateurId: op.id, dureeMinutes: 180 } });
  }

    // 13h + 3 h mord sur le rendez-vous de 15h...
    const conflits = await conflitsOperateur(op.id, dateParis(lundi, "13:00"), 180, matin.id);
    assert.deepEqual(conflits.map((c) => c.id), [apresMidi.id]);
    // ...alors que 11h30 + 3 h s'arrête juste avant.
    assert.equal((await conflitsOperateur(op.id, dateParis(lundi, "11:30"), 180, matin.id)).length, 0);

    // Le décalage effectif laisse une trace datée dans l'historique.
    const frais = await trouverRendezVous(matin.id);
    await deplacerRendezVous(frais!, dateParis(lundi, "11:30"));
    const relu = await trouverRendezVous(matin.id);
    assert.equal(relu!.dateHeure.getTime(), dateParis(lundi, "11:30").getTime());
    assert.ok(relu!.historique.some((h) => /^Déplacé du .* au /.test(h.libelle)));
});

test("suppression définitive refusée dès qu'il y a une pièce comptable", () => {
  const nu = { numeroFacture: null, acompteStatut: null, paiementConfirmeAt: null };
  assert.ok(suppressionDefinitivePossible(nu));
  assert.ok(!suppressionDefinitivePossible({ ...nu, numeroFacture: "F2026-0001" }));
  assert.ok(!suppressionDefinitivePossible({ ...nu, acompteStatut: "PAYE" }));
  assert.ok(!suppressionDefinitivePossible({ ...nu, paiementConfirmeAt: new Date() }));
  // Un acompte seulement en attente n'engage rien : le RDV reste supprimable.
  assert.ok(suppressionDefinitivePossible({ ...nu, acompteStatut: "EN_ATTENTE_PAIEMENT" }));
});

test("un créneau libre se réserve jusqu'au délai minimum avant le départ, pas en deçà", async () => {
  await operateur();
  const lundi = prochain(1);
  const depart = dateParis(lundi, "08:30");

    // L'horloge est pilotée : à 20 h un soir d'octobre, aucun créneau du jour
    // n'est à portée de la borne qu'on veut éprouver.
    const a = (minutesAvant: number) => new Date(depart.getTime() - minutesAvant * 60000);
    try {
      mock.timers.enable({ apis: ["Date"], now: a(DELAI_MINIMUM_MINUTES + 1) });
      assert.ok((await creneauxDisponibles(lundi, 150)).includes("08:30"), "31 min avant : encore réservable");

      mock.timers.setTime(a(DELAI_MINIMUM_MINUTES - 1).getTime());
      assert.ok(!(await creneauxDisponibles(lundi, 150)).includes("08:30"), "29 min avant : trop tard");
    } finally {
      mock.timers.reset();
    }
});

test("le dernier créneau réservable laisse le temps de payer avant le départ", () => {
  // Stripe impose un plancher de 30 min à l'expiration d'une session
  // Checkout : si on pouvait réserver à moins que cela du départ, l'acompte
  // se finaliserait après l'heure de la prestation.
  assert.ok(
    DELAI_MINIMUM_MINUTES > DUREE_BLOCAGE_MINUTES,
    `réservable à ${DELAI_MINIMUM_MINUTES} min du départ alors que le paiement reste ouvert ${DUREE_BLOCAGE_MINUTES} min`
  );
});

test("barème de déplacement : par tranche, et rien d'inventé au-delà", () => {
  assert.equal(fraisDeplacement(0), 0);
  assert.equal(fraisDeplacement(10), 0);
  assert.equal(fraisDeplacement(10.1), 10);
  assert.equal(fraisDeplacement(20), 10);
  assert.equal(fraisDeplacement(25), 15);
  assert.equal(fraisDeplacement(30), 15);
  // Au-delà du barème : null, qui veut dire « tarif particulier », pas gratuit.
  assert.equal(fraisDeplacement(DISTANCE_MAX_TARIFEE + 0.1), null);
  assert.equal(fraisDeplacement(-1), null);
});

test("le déplacement entre dans le prix et dans l'acompte", async () => {
  const client = await clientAvecVehicule();
  const resultat = await creerRendezVous({
    clientId: client.id,
    vehiculeId: client.vehicules[0].id,
    adresseId: client.adresses[0].id,
    packId: "pack-concession",
    dateHeure: dateParis(prochain(1), "08:30"),
    fraisDeplacement: 10,
    distanceKm: 18.7,
  });
  assert.ok(resultat.ok, !resultat.ok ? resultat.erreur : "");
  const rdv = resultat.valeur;

    const sansRoute = await calculerPrix("pack-concession", "BERLINE", []);
    assert.ok(sansRoute.ok);
    assert.equal(rdv.prixTotal, sansRoute.valeur.prixTotal + 10);
    assert.equal(rdv.fraisDeplacement, 10);
    assert.equal(rdv.distanceKm, 18.7);
    // L'acompte porte sur le total payé, déplacement compris.
    assert.equal(rdv.acompte, Math.round(rdv.prixTotal * 10) / 100);
});

test("une fiche client ne s'efface pas quand elle porte une facture", async () => {
  const client = await clientAvecVehicule();
  assert.equal(await obstacleSuppressionClient(client.id), null);

    const resultat = await creerRendezVous({
      clientId: client.id,
      vehiculeId: client.vehicules[0].id,
      adresseId: client.adresses[0].id,
      packId: "pack-concession",
      dateHeure: dateParis(prochain(1), "08:30"),
    });
    assert.ok(resultat.ok, !resultat.ok ? resultat.erreur : "");
    // Un rendez-vous sans trace comptable ne retient pas la fiche.
    assert.equal(await obstacleSuppressionClient(client.id), null);

    await db.rendezVous.update({ where: { id: resultat.valeur.id }, data: { numeroFacture: "F2026-0001" } });
    assert.match((await obstacleSuppressionClient(client.id)) ?? "", /facturé ou payé/);
});

test("une facture détaille le total sans jamais s'en écarter", async () => {
  const op = await operateur();
  const client = await clientAvecVehicule("SUV");
  const options = await db.option.findMany({ take: 2 });
  const resultat = await creerRendezVous({
    clientId: client.id,
    vehiculeId: client.vehicules[0].id,
    adresseId: client.adresses[0].id,
    packId: "pack-concession-luxe",
    dateHeure: dateParis(prochain(1), "08:30"),
    optionIds: options.map((o) => o.id),
    fraisDeplacement: 10,
    distanceKm: 18.7,
  });
  assert.ok(resultat.ok, !resultat.ok ? resultat.erreur : "");
  await db.rendezVous.update({
    where: { id: resultat.valeur.id },
    data: {
      operateurId: op.id,
      statut: "TERMINE",
      numeroFacture: "XD-2026-TEST01",
      modePaiement: "CARTE",
      paiementConfirmeAt: new Date(),
      acompteStatut: "PAYE",
    },
  });

    const facture = await factureParId(resultat.valeur.id);
    assert.ok(facture);
    const lignes = lignesFacture(facture);
    // Prestation + chaque option + déplacement : la somme des lignes vaut le
    // total du dossier. Une facture dont le détail ne reconstitue pas le
    // montant facturé est une facture contestable.
    const somme = Math.round(lignes.reduce((s, l) => s + l.total, 0) * 100) / 100;
    assert.equal(somme, facture.prixTotal);
    assert.ok(lignes.some((l) => /Déplacement/.test(l.libelle)));
    assert.equal(lignes.filter((l) => !/Déplacement/.test(l.libelle)).length, 1 + options.length);

    // Acompte encaissé déduit, solde = le reste.
    const regle = reglement(facture);
    assert.equal(Math.round((regle.acompte + regle.solde) * 100) / 100, facture.prixTotal);
});

test("un dossier sans facture n'en est pas une", async () => {
  const rdv = await nouveauRdv();
  assert.equal(await factureParId(rdv.id), null);
});

test("TVA : le HT et la taxe reconstituent le TTC au centime", () => {
  // Les prix publics sont annoncés TTC dans les conditions générales : la
  // ventilation part donc du TTC, elle ne le recalcule pas.
  for (const ttc of [269, 149, 199, 159, 0.01, 1234.56]) {
    const v = ventilerTva(ttc);
    assert.ok(v, "régime de TVA non renseigné");
    assert.ok(v.assujetti, "régime attendu : assujetti");
    assert.equal(Math.round((v.ht + v.tva) * 100) / 100, ttc);
    assert.equal(v.ttc, ttc);
  }
  const v = ventilerTva(269);
  assert.ok(v?.assujetti);
  assert.equal(v.ht, 224.17);
  assert.equal(v.tva, 44.83);
  // Plus rien ne manque aux mentions légales.
  assert.deepEqual(mentionsManquantes(), []);
  assert.equal(ENTREPRISE.regimeTva?.type, "ASSUJETTI");
});

test("un opérateur ne peut pas servir un créneau qui commence à son heure de début", async () => {
  // Pompignac → Bordeaux centre : le trajet ne tient pas entre 8h30 et 8h30.
  await db.operateur.create({
    data: {
      id: "op-domicile",
      prenom: "Mathieu",
      nom: "Caumeil",
      telephone: "0649368328",
      heureDebut: "08:30",
      heureFin: "18:00",
      latitudeDomicile: 44.847993,
      longitudeDomicile: -0.442582,
    },
  });
  const client = { latitude: 44.8412, longitude: -0.5696 }; // place de la Bourse
  const jour = prochain(1);

    const criteres = { ...client, dateHeure: dateParis(jour, "08:30"), dureeMinutes: 180 };
    assert.equal((await evaluerCandidats(criteres)).length, 0);
    // Le refus doit être expliqué, pas constaté : « tournées incompatibles »
    // enverrait chercher un problème de planning qui n'existe pas.
    assert.match(await diagnostiquerAbsenceDeCandidat(criteres), /arriver à l'heure.*trop tard/);

    // Plus tard dans la journée, le même trajet tient.
    assert.ok((await evaluerCandidats({ ...criteres, dateHeure: dateParis(jour, "11:30") })).length > 0);
});

test("un opérateur sans domicile géocodé n'est jamais candidat", async () => {
  await db.operateur.create({
    data: { id: "op-sans-domicile", prenom: "Sans", nom: "Domicile", telephone: "0600000002" },
  });
  const candidats = await evaluerCandidats({
    latitude: 44.8412,
    longitude: -0.5696,
    dateHeure: dateParis(prochain(1), "11:30"),
    dureeMinutes: 150,
  });
  assert.equal(candidats.length, 0);
});

test("une position hors de toute plausibilité est rejetée, pas enregistrée", () => {
  // Carignan-de-Bordeaux, à cinq minutes.
  assert.ok(dansLaZonePlausible(44.8113, -0.4739));
  // Carignan dans les Ardennes, ce que renvoie la Base Adresse Nationale
  // quand le code postal manque : 700 km, donc une homonymie, pas une
  // adresse lointaine.
  assert.ok(!dansLaZonePlausible(49.637, 5.164));
  assert.ok(RAYON_PLAUSIBLE_KM > DISTANCE_MAX_TARIFEE);
});

test("une adresse déjà enregistrée à l'autre bout de la France est regéocodée", async () => {
  const client = await db.client.create({
    data: {
      prenom: "Claire",
      nom: "Caumeil",
      telephone: "0611111111",
      // Position fausse, telle qu'elle a pu être écrite avant le garde-fou.
      adresses: { create: { adresse: "", ville: "Carignan", codePostal: "33360", latitude: 49.637, longitude: 5.164 } },
    },
    include: { adresses: true },
  });
  const point = await assurerGeocodage(client.adresses[0].id);
  assert.ok(point, "l'adresse aurait dû être regéocodée");
  assert.ok(dansLaZonePlausible(point.latitude, point.longitude));
  // Et le correctif est bien persisté, pas seulement retourné.
  const relue = await db.adresse.findUniqueOrThrow({ where: { id: client.adresses[0].id } });
  assert.ok(relue.latitude != null && dansLaZonePlausible(relue.latitude, relue.longitude!));
});

// Client géolocalisé à l'endroit voulu, pour éprouver les périmètres.
async function clientSitue(ville: string, latitude: number, longitude: number, telephone: string) {
  return db.client.create({
    data: {
      prenom: "Client",
      nom: ville,
      telephone,
      adresses: { create: { adresse: "1 rue de l'essai", ville, latitude, longitude } },
      vehicules: { create: { categorie: "BERLINE" } },
    },
    include: { adresses: true, vehicules: true },
  });
}

test("un seul opérateur actif : tout lui revient, sans périmètre à régler", async () => {
  const op = await operateur();
  const client = await clientSitue("Bordeaux", 44.8412, -0.5696, "0600001001");
  const resultat = await creerRendezVous({
    clientId: client.id,
    vehiculeId: client.vehicules[0].id,
    adresseId: client.adresses[0].id,
    packId: "pack-concession",
    dateHeure: dateParis(prochain(1), "11:30"),
  });
  assert.ok(resultat.ok, !resultat.ok ? resultat.erreur : "");

    const attribution = await attribuerAutomatiquement(resultat.valeur);
    assert.deepEqual(attribution, { attribue: true, operateurId: op.id, motif: "unique" });
    const relu = await trouverRendezVous(resultat.valeur.id);
    assert.equal(relu!.operateurId, op.id);
});

test("à plusieurs, le rendez-vous va à l'opérateur dont le secteur couvre l'adresse", async () => {
  const toulouse = await db.secteur.create({
    data: { nom: "Toulouse", ville: "Toulouse", latitude: 43.6045, longitude: 1.4442, rayonKm: 40 },
  });
  const bordeaux = await db.secteur.create({
    data: { nom: "Bordeaux", ville: "Bordeaux", latitude: 44.8378, longitude: -0.5792, rayonKm: 30 },
  });
  const mathieu = await db.operateur.create({
    data: { prenom: "Mathieu", nom: "C", telephone: "0600002001", secteurId: bordeaux.id, latitudeDomicile: 44.848, longitudeDomicile: -0.4426 },
  });
  const lucie = await db.operateur.create({
    data: { prenom: "Lucie", nom: "M", telephone: "0600002002", secteurId: toulouse.id, latitudeDomicile: 43.6045, longitudeDomicile: 1.4442 },
  });

    assert.deepEqual((await operateursCouvrant(43.6047, 1.4442)).map((o) => o.id), [lucie.id]);
    assert.deepEqual((await operateursCouvrant(44.8412, -0.5696)).map((o) => o.id), [mathieu.id]);

    const attribuer = async (ville: string, lat: number, lng: number, tel: string, heure: string) => {
      const c = await clientSitue(ville, lat, lng, tel);
      const r = await creerRendezVous({
        clientId: c.id,
        vehiculeId: c.vehicules[0].id,
        adresseId: c.adresses[0].id,
        packId: "pack-concession",
        dateHeure: dateParis(prochain(1), heure),
      });
      assert.ok(r.ok, !r.ok ? r.erreur : "");
      return attribuerAutomatiquement(r.valeur);
    };

    // Toulouse part à Lucie sans que Mathieu ait rien à valider.
    const tls = await attribuer("Toulouse", 43.6047, 1.4442, "0600002003", "11:30");
    assert.deepEqual(tls, { attribue: true, operateurId: lucie.id, motif: "perimetre" });
    const bdx = await attribuer("Bordeaux", 44.8412, -0.5696, "0600002004", "15:00");
    assert.deepEqual(bdx, { attribue: true, operateurId: mathieu.id, motif: "perimetre" });

    // Hors de tout périmètre, rien n'est attribué au hasard.
    const ailleurs = await attribuer("Paris", 48.8566, 2.3522, "0600002005", "11:30");
    assert.equal(ailleurs.attribue, false);
});

test("un barème saisi est remis en ordre, et refusé s'il est bancal", () => {
  assert.deepEqual(lireTranches([{ jusquaKm: 30, prix: 15 }, { jusquaKm: 10, prix: 0 }]), [
    { jusquaKm: 10, prix: 0 },
    { jusquaKm: 30, prix: 15 },
  ]);
  // Un barème à moitié valide facturerait des montants au hasard : on le
  // refuse en entier plutôt que d'en garder la moitié.
  assert.equal(lireTranches([{ jusquaKm: 10, prix: 0 }, { jusquaKm: -5, prix: 3 }]), null);
  assert.equal(lireTranches([{ jusquaKm: 10, prix: -1 }]), null);
  assert.equal(lireTranches([]), null);
  assert.equal(lireTranches(null), null);
});

test("chaque secteur facture le déplacement à son propre barème, depuis son centre", async () => {
  const toulouse = await db.secteur.create({
    data: {
      nom: "Toulouse",
      ville: "Toulouse",
      latitude: 43.6045,
      longitude: 1.4442,
      rayonKm: 40,
      tranches: [{ jusquaKm: 15, prix: 0 }, { jusquaKm: 35, prix: 20 }],
    },
  });
  await db.secteur.create({
    data: { nom: "Bordeaux", ville: "Bordeaux", latitude: 44.8378, longitude: -0.5792, rayonKm: 30 },
  });

    assert.equal((await secteurCouvrant(43.6047, 1.4442))?.id, toulouse.id);
    assert.equal((await secteurCouvrant(48.8566, 2.3522)), null);

    // Toulouse : son centre, ses tranches.
    const tls = await baremePour(43.6047, 1.4442);
    assert.equal(tls.secteur?.nom, "Toulouse");
    assert.equal(tls.depart.latitude, 43.6045);
    assert.equal(distanceMaxTarifee(tls.tranches), 35);
    // 12 km sont offerts à Toulouse (gratuit jusqu'à 15)...
    assert.equal(fraisDeplacement(12, tls.tranches), 0);
    assert.equal(fraisDeplacement(25, tls.tranches), 20);
    assert.equal(fraisDeplacement(40, tls.tranches), null);

    // ...alors qu'ils sont facturés 10 € au barème girondin.
    const bdx = await baremePour(44.8412, -0.5696);
    assert.equal(bdx.secteur?.nom, "Bordeaux");
    assert.equal(fraisDeplacement(12, bdx.tranches), 10);

    // Hors de tout secteur : barème historique, depuis Pompignac.
    const ailleurs = await baremePour(48.8566, 2.3522);
    assert.equal(ailleurs.secteur, null);
    assert.equal(ailleurs.depart.latitude, DEPART.latitude);
    assert.deepEqual([...ailleurs.tranches], [...TRANCHES_DEPLACEMENT]);
});

test("l'acompte peut être choisi, ou supprimé", async () => {
  const client = await clientAvecVehicule();
  const creer = (acompte?: number | null) =>
    creerRendezVous({
      clientId: client.id,
      vehiculeId: client.vehicules[0].id,
      adresseId: client.adresses[0].id,
      packId: "pack-concession",
      dateHeure: dateParis(prochain(1), "11:30"),
      acompte,
    });

    // Par défaut : les 10 % habituels.
    const parDefaut = await creer();
    assert.ok(parDefaut.ok, !parDefaut.ok ? parDefaut.erreur : "");
    assert.equal(parDefaut.valeur.acompte, Math.round(parDefaut.valeur.prixTotal * 10) / 100);

    // Aucun acompte : la totalité se règle à l'intervention.
    const sans = await creer(0);
    assert.ok(sans.ok, !sans.ok ? sans.erreur : "");
    assert.equal(sans.valeur.acompte, 0);

    // Montant négocié.
    const choisi = await creer(50);
    assert.ok(choisi.ok, !choisi.ok ? choisi.erreur : "");
    assert.equal(choisi.valeur.acompte, 50);

    // On n'encaisse jamais plus que la prestation, même si on le demande.
    const trop = await creer(99999);
    assert.ok(trop.ok, !trop.ok ? trop.erreur : "");
    assert.equal(trop.valeur.acompte, trop.valeur.prixTotal);
});

test("un opérateur ne reçoit jamais de SMS : seuls les clients en reçoivent", async () => {
  const op = await operateur();
  await db.operateur.update({ where: { id: op.id }, data: { telephone: "0699999999", email: "op@x.fr" } });
  const rdv = await nouveauRdv();

    await appliquerAffectation(rdv, op.id);
    await notifierAffectation(rdv, "test");

    const envoyes = await db.sms.findMany();
    assert.ok(envoyes.length > 0, "le client doit être prévenu");
    // Aucun message ne doit partir vers le numéro de l'opérateur, quel que
    // soit le motif : sa mission lui parvient par e-mail.
    assert.equal(
      envoyes.filter((s) => s.telephone.includes("699999999")).length,
      0,
      "un SMS est parti vers l'opérateur"
    );
    for (const s of envoyes) {
      assert.ok(!/Test Opérateur/.test(s.destinataire), "un SMS est adressé à l'opérateur");
    }
});

test("le PDF proposé au téléchargement est un vrai PDF, nommé d'après son numéro", async () => {
  // Il n'est plus joint au message — la pièce jointe faisait partir la
  // facture en indésirables — mais il doit rester un document valide.
  const op = await operateur();
  const client = await clientAvecVehicule("SUV");
  const options = await db.option.findMany({ take: 2 });
  const resultat = await creerRendezVous({
    clientId: client.id,
    vehiculeId: client.vehicules[0].id,
    adresseId: client.adresses[0].id,
    packId: "pack-concession-luxe",
    dateHeure: dateParis(prochain(1), "08:30"),
    optionIds: options.map((o) => o.id),
    fraisDeplacement: 10,
    distanceKm: 18.7,
  });
  assert.ok(resultat.ok, !resultat.ok ? resultat.erreur : "");
  await db.rendezVous.update({
    where: { id: resultat.valeur.id },
    data: {
      operateurId: op.id,
      statut: "TERMINE",
      numeroFacture: "XD-2026-TEST/42",
      modePaiement: "CARTE",
      paiementConfirmeAt: new Date(),
      acompteStatut: "PAYE",
    },
  });

    const facture = await factureParId(resultat.valeur.id);
    assert.ok(facture);
    const pdf = await genererFacturePdf(facture);
    assert.equal(Buffer.from(pdf.slice(0, 5)).toString(), "%PDF-");
    // Un PDF d'une facture complète pèse quelques kilo-octets : en dessous,
    // c'est une page vide ; très au-dessus, c'est qu'on y a mis autre chose.
    assert.ok(pdf.length > 1500 && pdf.length < 200_000, `taille inattendue : ${pdf.length}`);

    // Le nom de fichier ne doit pas pouvoir porter de séparateur de chemin.
    const nom = nomFichierFacture(facture);
    assert.equal(nom, "Facture-XD-2026-TEST42.pdf");
    assert.ok(!nom.includes("/"));
});

test("remise commerciale : elle porte sur les prestations, pas sur le déplacement", async () => {
  const op = await operateur();
  const client = await clientAvecVehicule("SUV");
  const options = await db.option.findMany({ take: 1 });

    const sans = await creerRendezVous({
      clientId: client.id,
      vehiculeId: client.vehicules[0].id,
      adresseId: client.adresses[0].id,
      packId: "pack-concession-luxe",
      dateHeure: dateParis(prochain(1), "08:30"),
      optionIds: options.map((o) => o.id),
      fraisDeplacement: 10,
    });
    assert.ok(sans.ok, !sans.ok ? sans.erreur : "");
    const prestations = sans.valeur.prixTotal - 10;

    const avec = await creerRendezVous({
      clientId: client.id,
      vehiculeId: client.vehicules[0].id,
      adresseId: client.adresses[0].id,
      packId: "pack-concession-luxe",
      dateHeure: dateParis(prochain(1), "11:30"),
      optionIds: options.map((o) => o.id),
      fraisDeplacement: 10,
      remisePourcent: 10,
    });
    assert.ok(avec.ok, !avec.ok ? avec.erreur : "");
    const rdv = avec.valeur;

    // 10 % des prestations seulement : les 10 € de route restent entiers.
    assert.equal(rdv.remisePourcent, 10);
    assert.equal(rdv.remiseMontant, Math.round(prestations * 10) / 100);
    assert.equal(rdv.prixTotal, Math.round((prestations - rdv.remiseMontant + 10) * 100) / 100);
    // L'acompte porte sur ce qui est réellement dû.
    assert.equal(rdv.acompte, Math.round(rdv.prixTotal * 10) / 100);

    // Et la facture la montre, sans que la somme des lignes dérive.
    await db.rendezVous.update({
      where: { id: rdv.id },
      data: { operateurId: op.id, statut: "TERMINE", numeroFacture: "XD-2026-REMISE", modePaiement: "ESPECES", paiementConfirmeAt: new Date() },
    });
    const facture = await factureParId(rdv.id);
    assert.ok(facture);
    const lignes = lignesFacture(facture);
    const ligneRemise = lignes.find((l) => /Remise/.test(l.libelle));
    assert.ok(ligneRemise, "la remise doit apparaître en ligne");
    assert.equal(ligneRemise.total, -rdv.remiseMontant);
    assert.equal(Math.round(lignes.reduce((s, l) => s + l.total, 0) * 100) / 100, facture.prixTotal);
});

test("attribuer, c'est confirmer : l'opérateur peut démarrer sans rien attendre", async () => {
  const op = await operateur();
  const client = await clientAvecVehicule();
  const resultat = await creerRendezVous({
    clientId: client.id,
    vehiculeId: client.vehicules[0].id,
    adresseId: client.adresses[0].id,
    packId: "pack-concession",
    dateHeure: dateParis(prochain(1), "11:30"),
  });
  assert.ok(resultat.ok, !resultat.ok ? resultat.erreur : "");
  assert.equal(resultat.valeur.statut, "EN_ATTENTE");

    const attribution = await attribuerAutomatiquement(resultat.valeur);
    assert.deepEqual(attribution, { attribue: true, operateurId: op.id, motif: "unique" });

    // Sans cela l'opérateur lit « en attente de confirmation par la
    // direction » et ne peut pas démarrer sa route.
    const relu = await trouverRendezVous(resultat.valeur.id);
    assert.equal(relu!.statut, "CONFIRME");
});

test("une réservation en ligne non payée n'est pas confirmée par l'attribution", async () => {
  await operateur();
  const client = await clientAvecVehicule();
  const resultat = await creerRendezVous({
    clientId: client.id,
    vehiculeId: client.vehicules[0].id,
    adresseId: client.adresses[0].id,
    packId: "pack-concession",
    dateHeure: dateParis(prochain(1), "15:00"),
  });
  assert.ok(resultat.ok, !resultat.ok ? resultat.erreur : "");
  // Le créneau est bloqué le temps du paiement Stripe, pas acquis.
  await db.rendezVous.update({
    where: { id: resultat.valeur.id },
    data: { acompteStatut: "EN_ATTENTE_PAIEMENT" },
  });
  const frais = await trouverRendezVous(resultat.valeur.id);

    await attribuerAutomatiquement(frais!);
    const relu = await trouverRendezVous(resultat.valeur.id);
    assert.equal(relu!.statut, "EN_ATTENTE", "confirmer avant le paiement acquitterait un créneau non réglé");

    // C'est l'acompte encaissé qui confirme.
    await enregistrerPaiement(relu!.id, "cs_test_confirme");
    const apresPaiement = await trouverRendezVous(resultat.valeur.id);
    assert.equal(apresPaiement!.statut, "CONFIRME");
});

test("au départ de l'opérateur, le client est prévenu avec son lien de suivi", async () => {
  await operateur();
  const client = await clientAvecVehicule();
  await db.client.update({ where: { id: client.id }, data: { email: "camille@example.test" } });
  const resultat = await creerRendezVous({
    clientId: client.id,
    vehiculeId: client.vehicules[0].id,
    adresseId: client.adresses[0].id,
    packId: "pack-concession",
    dateHeure: dateParis(prochain(1), "11:30"),
  });
  assert.ok(resultat.ok, !resultat.ok ? resultat.erreur : "");
  await attribuerAutomatiquement(resultat.valeur);

    const confirme = await trouverRendezVous(resultat.valeur.id);
    const route = await appliquerActionWorkflow(confirme!, { type: "DEMARRER_ROUTE" });
    assert.ok(route.ok, !route.ok ? route.error : "");

    await emailOperateurEnRoute((await trouverRendezVous(resultat.valeur.id))!);
    const relu = await trouverRendezVous(resultat.valeur.id);
    // L'envoi échoue en test (aucun fournisseur), mais la tentative est
    // consignée : c'est elle qui prouve que le client est bien destinataire.
    const trace = relu!.historique.find((h) => /est en route/.test(h.libelle));
    assert.ok(trace, "le départ doit déclencher un e-mail au client");
    assert.match(trace.libelle, /camille@example\.test/);
});

test("un client sans adresse e-mail ne bloque pas le départ", async () => {
  await operateur();
  const rdv = await nouveauRdv();
  await attribuerAutomatiquement(rdv);
  const confirme = await trouverRendezVous(rdv.id);
  assert.ok((await appliquerActionWorkflow(confirme!, { type: "DEMARRER_ROUTE" })).ok);
  const envoi = await emailOperateurEnRoute((await trouverRendezVous(rdv.id))!);
  assert.equal(envoi.envoye, false);
  assert.match(envoi.erreur ?? "", /sans adresse e-mail/);
});

test("le solde réclamé tient compte de l'acompte réellement encaissé", async () => {
  const rdv = await nouveauRdv();
  // Acompte annoncé mais jamais payé en ligne : il reste dû.
  assert.equal(soldeDu(rdv), rdv.prixTotal);

  await db.rendezVous.update({ where: { id: rdv.id }, data: { acompteStatut: "PAYE" } });
  const paye = await trouverRendezVous(rdv.id);
  assert.equal(soldeDu(paye!), Math.round((rdv.prixTotal - rdv.acompte) * 100) / 100);
});

test("acompte en ligne puis solde encaissé sur place : une seule facture", async () => {
  await operateur();
  const rdv = await nouveauRdv();
  // Attribué, donc confirmé : c'est ce qui autorise l'opérateur à partir.
  await attribuerAutomatiquement(rdv);
  // 10 % payés en ligne à la réservation.
  await db.rendezVous.update({ where: { id: rdv.id }, data: { acompteStatut: "PAYE" } });
  const paye = await trouverRendezVous(rdv.id);
  assert.equal(soldeDu(paye!), Math.round((rdv.prixTotal - rdv.acompte) * 100) / 100);

    // Déroulé jusqu'au paiement, en mode carte.
    const etapes: Parameters<typeof appliquerActionWorkflow>[1][] = [
      { type: "DEMARRER_ROUTE" },
      { type: "CONFIRMER_ARRIVEE" },
      { type: "SIGNATURE_CONTROLE", dataUrl: "data:image/png;base64,AAA" },
      { type: "PASSER_PHOTOS_AVANT" },
      { type: "PHOTO_AVANT" as const, cle: "av1", chemin: "x" },
      { type: "PASSER_LAVAGE" },
      { type: "TERMINER_LAVAGE" },
      { type: "PHOTO_APRES" as const, cle: "ap1", chemin: "x" },
      { type: "SIGNATURE_FIN", dataUrl: "data:image/png;base64,AAA" },
      { type: "PASSER_PAIEMENT" },
      { type: "CHOISIR_MODE_PAIEMENT", mode: "CARTE" },
    ];
    for (const etape of etapes) {
      const courant = await trouverRendezVous(rdv.id);
      const res = await appliquerActionWorkflow(courant!, etape);
      assert.ok(res.ok, !res.ok ? `${etape.type} : ${res.error}` : "");
    }

    // Tap to Pay ou terminal : on confirme sans avoir envoyé de lien.
    // Auparavant l'étape était refusée tant qu'un lien n'était pas parti.
    const avantPaiement = await trouverRendezVous(rdv.id);
    assert.equal(avantPaiement!.lienPaiementEnvoyeAt, null);
    const paiement = await appliquerActionWorkflow(avantPaiement!, { type: "CONFIRMER_PAIEMENT" });
    assert.ok(paiement.ok, !paiement.ok ? paiement.error : "");

    // Une seule facture, qui porte l'acompte et le solde.
    const facture = await factureParId(rdv.id);
    assert.ok(facture);
    const regle = reglement(facture);
    assert.equal(regle.acompte, rdv.acompte);
    assert.equal(regle.solde, Math.round((rdv.prixTotal - rdv.acompte) * 100) / 100);
    assert.equal(Math.round((regle.acompte + regle.solde) * 100) / 100, facture.prixTotal);
    assert.equal(Math.round(lignesFacture(facture).reduce((s, l) => s + l.total, 0) * 100) / 100, facture.prixTotal);
    const relu = await trouverRendezVous(rdv.id);
    assert.ok(relu!.historique.some((h) => /par carte sur place/.test(h.libelle)));
});

test("le lien d'avis ouvre le formulaire Google, pas une page de résultats", () => {
  const lien = ENTREPRISE.avisGoogle;
  // writereview ouvre la boîte de dialogue d'avis ; un lien de partage
  // (share.google) retombe sur une recherche où il faut encore trouver le
  // bouton, et la moitié des clients abandonne là.
  assert.match(lien, /^https:\/\/search\.google\.com\/local\/writereview\?placeid=/);
  assert.ok(!lien.includes("share.google"));
  // La fiche visée est bien celle de X Detailing.
  assert.match(lien, /ChIJEzMakwWxtmgRyql-ew6fdeA/);
});

test("une réservation en ligne prévient l'entreprise à son adresse de contact", async () => {
  // Rien n'écrivait jamais à contact@ : l'opérateur recevait sa mission, le
  // client sa confirmation, et la boîte publiée sur le site restait muette.
  const rdv = await nouveauRdv();
  await emailNouvelleReservation(rdv);

  // Brevo n'est pas configuré en test : l'envoi échoue, mais le journal
  // garde le destinataire visé — c'est lui qu'on vérifie.
  const avis = await db.journalAudit.findFirst({
    where: { entiteId: rdv.id, action: { startsWith: "EMAIL_AVIS_RESERVATION" } },
  });
  assert.ok(avis, "aucun avis de réservation journalisé");
  assert.equal((avis!.details as { destinataire?: string }).destinataire, ENTREPRISE.email);
});

test("l'acompte encaissé ne déclenche qu'un seul avis de réservation", async () => {
  const rdv = await nouveauRdv();
  await db.rendezVous.update({ where: { id: rdv.id }, data: { acompteStatut: "EN_ATTENTE_PAIEMENT" } });

  // Retour client et webhook Stripe arrivent ensemble : la garde qui protège
  // déjà le SMS doit protéger l'avis de la même façon.
  await Promise.all([enregistrerPaiement(rdv.id, "cs_avis"), enregistrerPaiement(rdv.id, "cs_avis")]);

  assert.equal(
    await db.journalAudit.count({
      where: { entiteId: rdv.id, action: { startsWith: "EMAIL_AVIS_RESERVATION" } },
    }),
    1
  );
});

/** Devis dans l'état demandé, avec un créneau proposé facultatif. */
async function nouveauDevis(
  statut: "ENVOYE" | "ACCEPTE" | "ACOMPTE_PAYE" = "ACOMPTE_PAYE",
  dateHeureSouhaitee: Date | null = null
) {
  const auteur = await db.utilisateur.create({
    data: { email: `devis-${Date.now()}@test.local`, passwordHash: "x", role: "OWNER" },
  });
  const ligne = await db.devis.create({
    data: {
      token: `tok-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      typeClient: "PARTICULIER",
      nomClient: "Camille Martin",
      telephoneClient: "0612345678",
      adresse: "Place de la Bourse",
      ville: "Bordeaux",
      codePostal: "33000",
      vehiculeDescription: "Clio",
      categorieVehicule: "CITADINE",
      packId: "pack-concession",
      optionIds: [],
      prixTotal: 149,
      acompte: 14.9,
      statut,
      dateHeureSouhaitee,
      creeParUtilisateurId: auteur.id,
      historique: [],
    },
  });
  return versDevis(ligne);
}

test("un devis ne peut pas être converti sur un créneau déjà pris", async () => {
  // Le créneau était seulement PROPOSÉ, jamais réservé : une réservation en
  // ligne a pu le prendre entre l'envoi du devis et son acceptation. La
  // conversion créait alors un second rendez-vous sur le même créneau.
  // Un opérateur actif est indispensable : sans lui creneauxDisponibles
  // renvoie une liste vide, et le test passerait sans rien prouver.
  await operateur();
  const creneau = dateParis(prochain(2), "08:30");
  const devis = await nouveauDevis("ACOMPTE_PAYE", creneau);
  await nouveauRdv(creneau);

  const resultat = await convertirDevisEnRdv(devis, creneau);
  assert.equal(resultat.ok, false);
  assert.match(!resultat.ok ? resultat.error : "", /plus disponible/);

  // Et le devis n'a pas changé d'état : il reste convertible ailleurs.
  const apres = await db.devis.findUniqueOrThrow({ where: { id: devis.id } });
  assert.equal(apres.statut, "ACOMPTE_PAYE");
  assert.equal(apres.rendezVousId, null);
});

test("un devis se convertit sur un créneau encore libre", async () => {
  await operateur();
  const creneau = dateParis(prochain(2), "11:30");
  const devis = await nouveauDevis("ACOMPTE_PAYE", creneau);

  const resultat = await convertirDevisEnRdv(devis, creneau);
  assert.ok(resultat.ok, !resultat.ok ? resultat.error : "");
  const rdv = await trouverRendezVous((resultat as { rendezVousId: string }).rendezVousId);
  assert.equal(rdv!.dateHeure.getTime(), creneau.getTime());
});

test("le créneau proposé dans un devis est confronté aux disponibilités réelles", async () => {
  await operateur();
  const jour = prochain(2);
  await nouveauRdv(dateParis(jour, "08:30"));

  // Créneau occupé : refusé, et le refus porte les créneaux encore libres.
  const occupe = await resoudreCreneauSouhaite("pack-concession", jour, "08:30");
  assert.equal(occupe.ok, false);
  if (!occupe.ok) {
    assert.equal(occupe.statut, 409);
    assert.ok(!occupe.creneaux?.includes("08:30"));
    assert.ok((occupe.creneaux?.length ?? 0) > 0, "aucun créneau de repli proposé");
  }

  // Créneau libre : accepté, à l'instant exact attendu.
  const libre = await resoudreCreneauSouhaite("pack-concession", jour, "11:30");
  assert.ok(libre.ok);
  assert.equal(libre.ok && libre.dateHeure?.getTime(), dateParis(jour, "11:30").getTime());

  // Pas de créneau : permis, on chiffre parfois avant de savoir quand.
  const sans = await resoudreCreneauSouhaite("pack-concession", undefined, undefined);
  assert.ok(sans.ok);
  assert.equal(sans.ok && sans.dateHeure, null);

  // Moitié renseigné : erreur de saisie, pas un devis sans date.
  const moitie = await resoudreCreneauSouhaite("pack-concession", jour, "");
  assert.equal(moitie.ok, false);
  assert.equal(!moitie.ok && moitie.statut, 400);
});

test("l'acceptation d'un devis par le client prévient l'entreprise", async () => {
  // Elle ne se lisait que dans le journal d'audit, ou en rouvrant le devis
  // par hasard.
  const devis = await nouveauDevis("ENVOYE");
  assert.ok((await accepterDevis(devis)).ok);

  const avis = await db.journalAudit.findFirst({
    where: { entiteId: devis.id, action: { startsWith: "EMAIL_DEVIS_ACCEPTE" } },
  });
  assert.ok(avis, "aucun avis d'acceptation journalisé");
  assert.equal((avis!.details as { destinataire?: string }).destinataire, ENTREPRISE.email);
});

test("l'acompte d'un devis encaissé prévient l'entreprise, une seule fois", async () => {
  await operateur();
  const devis = await nouveauDevis("ACCEPTE", dateParis(prochain(2), "11:30"));

  // Retour du client et webhook Stripe arrivent souvent ensemble : la garde
  // d'idempotence doit couvrir l'avis comme elle couvre la bascule d'état.
  await Promise.all([
    enregistrerPaiementDevis(devis.id, "cs_devis"),
    enregistrerPaiementDevis(devis.id, "cs_devis"),
  ]);

  assert.equal(
    await db.journalAudit.count({
      where: { entiteId: devis.id, action: { startsWith: "EMAIL_ACOMPTE_DEVIS_PAYE" } },
    }),
    1
  );
  assert.equal((await db.devis.findUniqueOrThrow({ where: { id: devis.id } })).statut, "ACOMPTE_PAYE");
});

test("l'avis d'acompte signale un créneau devenu indisponible", async () => {
  // Le créneau du devis n'a jamais été réservé. Annoncer « plus qu'à créer
  // le rendez-vous » alors que l'heure est partie ferait perdre le temps
  // qu'on cherche à gagner.
  await operateur();
  const creneau = dateParis(prochain(2), "11:30");
  const devis = await nouveauDevis("ACOMPTE_PAYE", creneau);

  // Brevo n'est pas configuré en test : on branche une capture le temps de
  // l'appel, pour lire le corps du message sans rien envoyer.
  const fetchOrigine = globalThis.fetch;
  const envois: { htmlContent: string }[] = [];
  process.env.BREVO_API_KEY = "factice";
  process.env.BREVO_EMAIL_SENDER = "factice@test.local";
  globalThis.fetch = (async (_u: unknown, init: { body: string }) => {
    envois.push(JSON.parse(init.body));
    return { ok: true, json: async () => ({}) } as unknown as Response;
  }) as unknown as typeof fetch;

  try {
    // Créneau encore libre : aucune alerte.
    await emailAcompteDevisPaye(devis);
    assert.ok(!envois[0].htmlContent.includes("plus libre"), "alerte à tort");

    // Le créneau est pris : l'alerte apparaît.
    await nouveauRdv(creneau);
    await emailAcompteDevisPaye(devis);
    assert.match(envois[1].htmlContent, /n&#39;est plus libre|n'est plus libre/);
    assert.match(envois[1].htmlContent, /convenir d'une autre heure|convenir d&#39;une autre heure/);
  } finally {
    globalThis.fetch = fetchOrigine;
    delete process.env.BREVO_API_KEY;
    delete process.env.BREVO_EMAIL_SENDER;
  }
});

test("supplément et réduction coexistent, chacun sur sa ligne de facture", async () => {
  // Le cas de Mathieu : la prestation a débordé (+21 €) mais les cuirs
  // annoncés n'ont pas été traités (−25 €). Deux raisons distinctes : les
  // fondre en « −4 € » rendrait la facture indéfendable.
  const rdv = await nouveauRdv();
  const avant = rdv.prixTotal;

  assert.ok((await ajouterAjustement(rdv, 21, "Temps supplémentaire")).ok);
  assert.ok((await ajouterAjustement(rdv, -25, "Cuirs non traités")).ok);

  assert.equal(totalAjustements(rdv), -4);
  assert.equal(rdv.prixTotal, Math.round((avant - 4) * 100) / 100);

  await db.rendezVous.update({
    where: { id: rdv.id },
    data: { statut: "TERMINE", numeroFacture: "XD-TEST-0001", paiementConfirmeAt: new Date(), version: { increment: 1 } },
  });
  const facture = (await factureParId(rdv.id))!;
  const lignes = lignesFacture(facture);

  const plus = lignes.find((l) => l.libelle === "Temps supplémentaire");
  const moins = lignes.find((l) => l.libelle === "Cuirs non traités");
  assert.equal(plus?.total, 21);
  assert.equal(moins?.total, -25);

  // La prestation garde son tarif d'origine : tout l'intérêt des lignes
  // séparées est là.
  assert.equal(lignes[0].total, avant - facture.fraisDeplacement);

  // Et la somme des lignes retombe sur le total.
  assert.equal(Math.round(lignes.reduce((s, l) => s + l.total, 0) * 100) / 100, rdv.prixTotal);
});

test("une correction exige une raison, et ne peut pas rendre le total négatif", async () => {
  const rdv = await nouveauRdv();

  const sansMotif = await ajouterAjustement(rdv, 20, "");
  assert.equal(sansMotif.ok, false);
  assert.match(!sansMotif.ok ? sansMotif.error : "", /raison/i);

  const nul = await ajouterAjustement(rdv, 0, "Rien");
  assert.equal(nul.ok, false);

  const tropBas = await ajouterAjustement(rdv, -rdv.prixTotal - 1, "Erreur de saisie");
  assert.equal(tropBas.ok, false);

  // Un acompte encaissé pose un plancher : descendre dessous créerait un
  // solde négatif que rien ne sait rendre.
  await db.rendezVous.update({ where: { id: rdv.id }, data: { acompteStatut: "PAYE", version: { increment: 1 } } });
  const paye = (await trouverRendezVous(rdv.id))!;
  const sousAcompte = await ajouterAjustement(paye, -(paye.prixTotal - paye.acompte) - 1, "Geste commercial");
  assert.equal(sousAcompte.ok, false);
  assert.match(!sousAcompte.ok ? sousAcompte.error : "", /acompte/i);
});

test("une correction posée par erreur se retire, et le total revient", async () => {
  const rdv = await nouveauRdv();
  const avant = rdv.prixTotal;
  assert.ok((await ajouterAjustement(rdv, 21, "Temps supplémentaire")).ok);
  assert.ok((await ajouterAjustement(rdv, -25, "Cuirs non traités")).ok);

  // On retire la seconde : la première doit survivre intacte.
  assert.ok((await retirerAjustement(rdv, 1)).ok);
  assert.equal(rdv.ajustements.length, 1);
  assert.equal(rdv.ajustements[0].motif, "Temps supplémentaire");
  assert.equal(rdv.prixTotal, avant + 21);

  assert.ok((await retirerAjustement(rdv, 0)).ok);
  assert.equal(rdv.prixTotal, avant);

  await db.rendezVous.update({
    where: { id: rdv.id },
    data: { statut: "TERMINE", numeroFacture: "XD-TEST-0002", paiementConfirmeAt: new Date(), version: { increment: 1 } },
  });
  const lignes = lignesFacture((await factureParId(rdv.id))!);
  assert.ok(!lignes.some((l) => l.libelle === "Temps supplémentaire"));
});

test("les photos sont libres : nombre, étiquette, et aucune n'est obligatoire", async () => {
  // Trois allers-retours sur ce sujet. Mathieu voulait photographier ce qui
  // compte sur CE véhicule — un coffre, un moteur — et pouvoir avancer même
  // quand les photos sont impossibles.
  const cree = await nouveauRdv();
  await db.rendezVous.update({
    where: { id: cree.id },
    data: { statut: "PHOTOS_AVANT", version: { increment: 1 } },
  });
  const rdv = (await trouverRendezVous(cree.id))!;

  // Aucune photo : l'étape passe quand même, et l'absence est consignée.
  assert.ok((await appliquerActionWorkflow(rdv, { type: "PASSER_LAVAGE" })).ok);
  const vide = (await trouverRendezVous(cree.id))!;
  assert.equal(vide.photosAvant.length, 0);
  assert.ok(vide.historique.some((e) => e.libelle.includes("sans photo avant")));

  // Autant de photos qu'on veut, avec l'étiquette qu'on veut.
  await db.rendezVous.update({
    where: { id: cree.id },
    data: { statut: "PHOTOS_AVANT", version: { increment: 1 } },
  });
  const reprise = (await trouverRendezVous(cree.id))!;
  for (const [cle, libelle] of [["p1", "Coffre"], ["p2", "Moteur"], ["p3", "Rayure aile"], ["p4", "Jantes"], ["p5", "Habitacle"]]) {
    assert.ok((await appliquerActionWorkflow(reprise, { type: "PHOTO_AVANT", cle, chemin: `x/${cle}.jpg`, libelle })).ok);
  }
  assert.equal(reprise.photosAvant.length, 5);
  assert.equal(libellePhoto(reprise.photosAvant[2], 2), "Rayure aile");

  // Renommer après coup.
  assert.ok((await appliquerActionWorkflow(reprise, { type: "ETIQUETER_PHOTO", etape: "avant", cle: "p3", libelle: "Rayure aile avant droite" })).ok);

  // Retirer un cliché raté, sans toucher aux autres.
  assert.ok((await appliquerActionWorkflow(reprise, { type: "SUPPRIMER_PHOTO", etape: "avant", cle: "p2" })).ok);
  assert.equal(reprise.photosAvant.length, 4);
  assert.ok(!reprise.photosAvant.some((p) => p.cle === "p2"));

  // Relu depuis la base, et pas seulement en mémoire.
  const relu = (await trouverRendezVous(cree.id))!;
  assert.equal(relu.photosAvant.length, 4);
  assert.equal(relu.photosAvant.find((p) => p.cle === "p3")!.libelle, "Rayure aile avant droite");

  // Une photo sans étiquette porte un repli numéroté : une image dont
  // personne ne sait ce qu'elle cadre ne prouve rien.
  assert.ok((await appliquerActionWorkflow(reprise, { type: "PHOTO_AVANT", cle: "p6", chemin: "x/p6.jpg" })).ok);
  assert.equal(libellePhoto(reprise.photosAvant[4], 4), "Photo 5");
});

/** Amène un rendez-vous jusqu'à l'étape de paiement, prêt à être clôturé. */
async function pretAEncaisser() {
  const cree = await nouveauRdv();
  await db.rendezVous.update({
    where: { id: cree.id },
    data: { statut: "PAIEMENT", modePaiement: "ESPECES", version: { increment: 1 } },
  });
  return (await trouverRendezVous(cree.id))!;
}

test("les numéros de facture se suivent, sans trou", async () => {
  // Ils étaient dérivés de l'identifiant du rendez-vous : uniques, mais sans
  // ordre. L'article 242 nonies A du CGI impose une séquence continue.
  const annee = new Date().getUTCFullYear();

  const premier = await pretAEncaisser();
  assert.ok((await appliquerActionWorkflow(premier, { type: "CONFIRMER_PAIEMENT" })).ok);
  assert.equal(premier.numeroFacture, `FACT-${annee}-0001`);

  const second = await pretAEncaisser();
  assert.ok((await appliquerActionWorkflow(second, { type: "CONFIRMER_PAIEMENT" })).ok);
  assert.equal(second.numeroFacture, `FACT-${annee}-0002`);

  // Le numéro est inscrit à l'historique : c'est lui qu'on retrouve en cas
  // de contestation.
  const relu = (await trouverRendezVous(second.id))!;
  assert.equal(relu.numeroFacture, `FACT-${annee}-0002`);
  assert.ok(relu.historique.some((e) => e.libelle.includes(`FACT-${annee}-0002`)));
});

test("deux clôtures simultanées obtiennent deux numéros distincts", async () => {
  const a = await pretAEncaisser();
  const b = await pretAEncaisser();
  await Promise.all([
    appliquerActionWorkflow(a, { type: "CONFIRMER_PAIEMENT" }),
    appliquerActionWorkflow(b, { type: "CONFIRMER_PAIEMENT" }),
  ]);
  assert.ok(a.numeroFacture);
  assert.ok(b.numeroFacture);
  assert.notEqual(a.numeroFacture, b.numeroFacture);
});

test("un enregistrement rejeté ne consomme pas de numéro", async () => {
  // Sans transaction, chaque conflit de version aurait creusé un trou dans
  // la séquence — exactement ce qu'un contrôle demande d'expliquer.
  const annee = new Date().getUTCFullYear();
  const rdv = await pretAEncaisser();

  // Quelqu'un d'autre a modifié le dossier entre-temps : le verrou optimiste
  // refusera l'écriture.
  await db.rendezVous.update({ where: { id: rdv.id }, data: { version: { increment: 1 } } });
  await assert.rejects(() => appliquerActionWorkflow(rdv, { type: "CONFIRMER_PAIEMENT" }), ConflitDeVersion);

  // Le compteur n'a pas bougé : la facture suivante prend bien le 0001.
  const suivant = await pretAEncaisser();
  assert.ok((await appliquerActionWorkflow(suivant, { type: "CONFIRMER_PAIEMENT" })).ok);
  assert.equal(suivant.numeroFacture, `FACT-${annee}-0001`);
});

test("chaque année repart à 0001", async () => {
  const numero = await attribuerNumeroFacture(db, false, new Date("2030-03-15T12:00:00Z"));
  assert.equal(numero, "FACT-2030-0001");
  assert.equal(await attribuerNumeroFacture(db, false, new Date("2030-11-02T12:00:00Z")), "FACT-2030-0002");
  // Une autre année a son propre compteur.
  assert.equal(await attribuerNumeroFacture(db, false, new Date("2031-01-02T12:00:00Z")), "FACT-2031-0001");
});

test("particuliers et professionnels avancent dans deux suites séparées", async () => {
  // Deux séries distinctes, décidées le 14 décembre 2026 : une facture
  // pro ne doit jamais consommer un numéro de la suite des particuliers,
  // ni l'inverse. C'est tout l'intérêt de la séparation — si les deux
  // compteurs se mélangeaient, chaque suite aurait des trous.
  const quand = new Date("2032-05-10T12:00:00Z");
  assert.equal(await attribuerNumeroFacture(db, false, quand), "FACT-2032-0001");
  assert.equal(await attribuerNumeroFacture(db, true, quand), "PRO-2032-0001");
  assert.equal(await attribuerNumeroFacture(db, false, quand), "FACT-2032-0002");
  assert.equal(await attribuerNumeroFacture(db, true, quand), "PRO-2032-0002");
});

test("terminer une prestation la fait basculer du CA réservé au CA réalisé", async () => {
  // Terminer n'encaisse pas : le CA encaissé n'avance que lorsque le
  // règlement est validé. Annoncer de l'argent qu'on n'a pas est la faute
  // que cette séparation évite.
  const rdv = await nouveauRdv();
  // La période mesurée doit contenir le rendez-vous. « Ce mois-ci » cessait
  // de le contenir dès que le prochain lundi tombait le mois suivant : le
  // test virait au rouge fin décembre sans qu'aucune règle ait bougé.
  const jourDuRdv = jourParis(rdv.dateHeure);
  const periode = { periode: "personnalisee" as const, du: jourDuRdv, au: jourDuRdv };
  const avant = await indicateurs(periode);
  assert.ok(avant.caReserve >= rdv.prixTotal);
  const encaisseAvant = avant.encaisseVerifie;

  assert.ok((await appliquerActionWorkflow(rdv, { type: "TERMINER_PRESTATION" })).ok);
  assert.equal(rdv.statut, "TERMINE");

  const apres = await indicateurs(periode);
  assert.equal(apres.caReserve, Math.round((avant.caReserve - rdv.prixTotal) * 100) / 100);
  assert.equal(apres.caRealise, Math.round((avant.caRealise + rdv.prixTotal) * 100) / 100);
  assert.equal(apres.encaisseVerifie, encaisseAvant);

  // L'absence de relevé est inscrite : ces pièces protègent en cas de litige.
  const relu = (await trouverRendezVous(rdv.id))!;
  assert.ok(relu.historique.some((e) => e.libelle.includes("sans relevé")));
});

test("un paiement se confirme encore sur un dossier terminé d'avance", async () => {
  // La clôture directe ne réclame pas le règlement : il faut pouvoir le
  // valider ensuite, et c'est lui qui émet la facture.
  const rdv = await nouveauRdv();
  assert.ok((await appliquerActionWorkflow(rdv, { type: "TERMINER_PRESTATION" })).ok);
  assert.equal(rdv.numeroFacture, null);

  await db.rendezVous.update({ where: { id: rdv.id }, data: { modePaiement: "ESPECES", version: { increment: 1 } } });
  const pret = (await trouverRendezVous(rdv.id))!;
  assert.ok((await appliquerActionWorkflow(pret, { type: "CONFIRMER_PAIEMENT" })).ok);
  assert.ok(pret.numeroFacture?.startsWith("FACT-"));
  assert.ok(pret.paiementConfirmeAt);

  // Et pas deux fois.
  const seconde = await appliquerActionWorkflow(pret, { type: "CONFIRMER_PAIEMENT" });
  assert.equal(seconde.ok, false);
});

test("les douze statuts du workflow se lisent en quatre états", async () => {
  // Le détail pilote l'application opérateur ; la direction veut savoir si
  // c'est confirmé, en cours, terminé ou annulé.
  assert.equal(etatSimple("CONFIRME"), "CONFIRME");
  for (const s of ["EN_ROUTE", "ARRIVE", "CONTROLE", "PHOTOS_AVANT", "LAVAGE", "PHOTOS_APRES", "PAIEMENT"] as const) {
    assert.equal(etatSimple(s), "EN_COURS", s);
  }
  assert.equal(etatSimple("TERMINE"), "TERMINE");
  assert.equal(etatSimple("ANNULE"), "ANNULE");
});

/** Rendez-vous clôturé, donc facturé. */
async function facture() {
  const rdv = await pretAEncaisser();
  assert.ok((await appliquerActionWorkflow(rdv, { type: "CONFIRMER_PAIEMENT" })).ok);
  return rdv;
}

test("factures, avoirs et devis ont chacun leur séquence", async () => {
  // Mélanger les séries créerait dans la suite des factures des numéros ne
  // correspondant à aucune vente.
  const annee = new Date().getUTCFullYear();
  assert.equal(await attribuerNumero(db, "FACTURE"), `FACT-${annee}-0001`);
  assert.equal(await attribuerNumero(db, "AVOIR"), `AV-${annee}-0001`);
  assert.equal(await attribuerNumero(db, "DEVIS"), `DV-${annee}-0001`);
  // Chacune avance de son côté.
  assert.equal(await attribuerNumero(db, "AVOIR"), `AV-${annee}-0002`);
  assert.equal(await attribuerNumero(db, "FACTURE"), `FACT-${annee}-0002`);
});

test("annuler une prestation facturée émet un avoir d'office", async () => {
  // Sans lui, la facture reste chez le client et le montant en
  // comptabilité, sans aucune trace de la contrepassation.
  const rdv = await facture();
  const avoir = await contrepasserFacture(rdv, "Client absent", "direction@test.local");
  assert.ok(avoir?.ok);

  const avoirs = await db.avoir.findMany({ where: { rendezVousId: rdv.id } });
  assert.equal(avoirs.length, 1);
  assert.equal(avoirs[0].montant.toNumber(), rdv.prixTotal);
  assert.equal(avoirs[0].numeroFacture, rdv.numeroFacture);
  assert.match(avoirs[0].numero, /^AV-\d{4}-\d{4}$/);
  assert.equal(avoirs[0].motif, "Client absent");

  // Une seconde annulation ne contrepasse rien : tout l'est déjà.
  assert.equal(await contrepasserFacture(rdv, "Encore", null), null);
});

test("le cumul des avoirs ne dépasse jamais le montant facturé", async () => {
  // Rendre plus que ce qui a été facturé ne s'explique pas devant un
  // contrôle.
  const rdv = await facture();
  assert.ok((await etablirAvoir(rdv, 40, "Prestation partielle", "test@local")).ok);
  assert.equal(await totalAvoirs(rdv.id), 40);

  const trop = await etablirAvoir(rdv, rdv.prixTotal, "Encore", "test@local");
  assert.equal(trop.ok, false);
  assert.match(!trop.ok ? trop.error : "", /dépasse/i);

  // Le solde exact passe, et ferme la facture.
  const reste = Math.round((rdv.prixTotal - 40) * 100) / 100;
  assert.ok((await etablirAvoir(rdv, reste, "Solde annulé", "test@local")).ok);
  const apres = await etablirAvoir(rdv, 1, "Une fois de trop", "test@local");
  assert.equal(apres.ok, false);
  assert.match(!apres.ok ? apres.error : "", /entièrement annulée/i);
});

test("un avoir n'existe pas sans facture", async () => {
  const rdv = await nouveauRdv();
  const sansFacture = await etablirAvoir(rdv, 10, "Geste", null);
  assert.equal(sansFacture.ok, false);
  assert.match(!sansFacture.ok ? sansFacture.error : "", /facture/i);
});

test("aucune commission sur les prestations de l'exploitant", async () => {
  // Le taux était écrit en dur à 18 % et appliqué à TOUT LE MONDE : les
  // prestations que le gérant réalisait lui-même étaient comptées avec une
  // commission de licence qu'il ne doit à personne.
  const reglages = await lireReglages();

  assert.equal(tauxApplicable({ sousLicence: false, tauxCommission: 0.18 }, reglages), 0);
  assert.equal(tauxApplicable({ sousLicence: true, tauxCommission: 0.18 }, reglages), 0.18);
  // Un taux propre l'emporte sur le défaut.
  assert.equal(tauxApplicable({ sousLicence: true, tauxCommission: 0.12 }, reglages), 0.12);
  // Zéro est une valeur, pas une absence : elle ne doit pas retomber sur le défaut.
  assert.equal(tauxApplicable({ sousLicence: true, tauxCommission: 0 }, reglages), 0);
  // Sans opérateur rattaché, la prestation est faite en interne.
  assert.equal(tauxApplicable(null, reglages), 0);
  // L'interrupteur général met tout à zéro.
  assert.equal(
    tauxApplicable({ sousLicence: true, tauxCommission: 0.18 }, { ...reglages, commissionActive: false }),
    0
  );
});

test("le taux est figé à la clôture, et ne bouge plus ensuite", async () => {
  // Sans ce gel, relever le taux demain recalculerait les commissions des
  // mois déjà clos : une comptabilité ne se réécrit pas après coup.
  const op = await db.operateur.create({
    data: { prenom: "Sous", nom: "Licence", telephone: "0600000055", sousLicence: true, tauxCommission: 0.18 },
  });
  const cree = await nouveauRdv();
  await db.rendezVous.update({
    where: { id: cree.id },
    data: { operateurId: op.id, statut: "PAIEMENT", modePaiement: "ESPECES", version: { increment: 1 } },
  });
  const rdv = (await trouverRendezVous(cree.id))!;
  assert.ok((await appliquerActionWorkflow(rdv, { type: "CONFIRMER_PAIEMENT" })).ok);

  const attendu = Math.round(rdv.prixTotal * 0.18 * 100) / 100;
  assert.equal(Number(rdv.tauxCommission), 0.18);
  assert.equal(rdv.commissionMontant, attendu);

  // Le taux change : la prestation déjà close garde le sien.
  await db.operateur.update({ where: { id: op.id }, data: { tauxCommission: 0.3 } });
  const relu = (await trouverRendezVous(cree.id))!;
  assert.equal(Number(relu.tauxCommission), 0.18);
  assert.equal(relu.commissionMontant, attendu);
});

test("une prestation de l'exploitant se clôture sans commission", async () => {
  const exploitant = await db.operateur.create({
    data: { prenom: "Mathieu", nom: "Exploitant", telephone: "0600000056", sousLicence: false },
  });
  const cree = await nouveauRdv();
  await db.rendezVous.update({
    where: { id: cree.id },
    data: { operateurId: exploitant.id, statut: "PAIEMENT", modePaiement: "ESPECES", version: { increment: 1 } },
  });
  const rdv = (await trouverRendezVous(cree.id))!;
  assert.ok((await appliquerActionWorkflow(rdv, { type: "CONFIRMER_PAIEMENT" })).ok);

  assert.equal(Number(rdv.tauxCommission), 0);
  assert.equal(rdv.commissionMontant, 0);
  assert.ok(rdv.historique.some((e) => e.libelle.includes("Aucune commission")));
});

test("le dossier comptable rassemble le mois, dans l'ordre et sans doublon", async () => {
  // Transmettre un mois demandait de télécharger les factures une par une.
  const mois = jourParis(new Date()).slice(0, 7);
  const op = await operateur();

  // Trois factures sur le mois, créées dans le désordre.
  for (const jour of ["15", "03", "22"]) {
    const rdv = await nouveauRdv();
    await db.rendezVous.update({
      where: { id: rdv.id },
      data: {
        operateurId: op.id,
        statut: "TERMINE",
        numeroFacture: `XD-TEST-${jour}`,
        paiementConfirmeAt: dateParis(`${mois}-${jour}`, "10:00"),
        version: { increment: 1 },
      },
    });
  }
  // Et une hors du mois, qui ne doit pas s'y glisser.
  const horsMois = await nouveauRdv();
  const { debut } = bornesMois(mois);
  await db.rendezVous.update({
    where: { id: horsMois.id },
    data: {
      statut: "TERMINE",
      numeroFacture: "XD-TEST-HORS",
      paiementConfirmeAt: new Date(debut.getTime() - 86400000),
      version: { increment: 1 },
    },
  });

  const contenu = await contenuDuMois(mois);
  assert.equal(contenu.clients.length, 3);
  // Chronologique, quel que soit l'ordre de création.
  assert.deepEqual(
    contenu.clients.map((c) => c.numeroFacture),
    ["XD-TEST-03", "XD-TEST-15", "XD-TEST-22"]
  );
  // Aucun doublon, et rien venu d'un autre mois.
  assert.equal(new Set(contenu.clients.map((c) => c.numeroFacture)).size, 3);
  assert.ok(!contenu.clients.some((c) => c.numeroFacture === "XD-TEST-HORS"));

  // Le PDF s'assemble et porte les trois pièces, plus la page de garde.
  const dossier = await genererDossierMensuel(mois, "CLIENTS");
  assert.equal(dossier.nbClients, 3);
  assert.equal(dossier.manquantes.length, 0);
  // Un PDF commence par %PDF.
  assert.equal(Buffer.from(dossier.pdf.slice(0, 4)).toString(), "%PDF");

  // Le périmètre fournisseurs seul n'embarque aucune facture client.
  const seulsFournisseurs = await genererDossierMensuel(mois, "FOURNISSEURS");
  assert.equal(seulsFournisseurs.nbClients, 0);
});

test("une facture fournisseur sans fichier lisible est signalée, pas tue", async () => {
  // Un export qui perd une pièce en silence est pire qu'un export qui
  // échoue : le comptable ne saura pas qu'il lui en manque une.
  const mois = jourParis(new Date()).slice(0, 7);
  await db.factureFournisseur.create({
    data: {
      fournisseur: "Total", reference: "FA-1", date: dateParis(`${mois}-05`),
      montantTtc: 80, categorie: "CARBURANT",
      chemin: "comptabilite/inexistant.pdf", nomFichier: "facture.pdf", typeMime: "application/pdf",
    },
  });
  const dossier = await genererDossierMensuel(mois, "FOURNISSEURS");
  assert.equal(dossier.nbFournisseurs, 1);
  assert.deepEqual(dossier.manquantes, ["FA-1"]);
});

// --- Promotions ---------------------------------------------------------

/** Une opération en base, sur une formule ou sur tout le catalogue. */
async function promotion(donnees: {
  packId?: string | null;
  nom?: string;
  type?: "POURCENT" | "MONTANT";
  valeur: number;
  debut?: Date | null;
  fin?: Date | null;
  actif?: boolean;
}) {
  return db.promotion.create({
    data: {
      packId: donnees.packId ?? null,
      nom: donnees.nom ?? "Offre test",
      type: donnees.type ?? "POURCENT",
      valeur: donnees.valeur,
      debut: donnees.debut ?? null,
      fin: donnees.fin ?? null,
      actif: donnees.actif ?? true,
    },
  });
}

const DANS_UNE_SEMAINE = () => new Date(Date.now() + 7 * 864e5);
const IL_Y_A_UNE_SEMAINE = () => new Date(Date.now() - 7 * 864e5);

test("une promotion remise la formule, et seulement elle", async () => {
  // Remiser les options avec la formule donnerait plus que ce que
  // l'opération annonce : « -20 % sur le lavage » ne promet rien sur le
  // traitement du cuir.
  await promotion({ packId: "pack-concession", valeur: 20 });

  const seule = await calculerPrix("pack-concession", "BERLINE", []);
  assert.ok(seule.ok);
  assert.equal(seule.valeur.prixPlein, 139);
  assert.equal(seule.valeur.prixTotal, 111.2);
  assert.equal(seule.valeur.promotion?.montant, 27.8);
  assert.equal(seule.valeur.promotion?.mention, "-20 %");
  // L'acompte porte sur le prix réellement dû, pas sur le prix barré.
  assert.equal(seule.valeur.acompte, 11.12);

  const avecOption = await calculerPrix("pack-concession", "BERLINE", ["option-cuir"]);
  assert.ok(avecOption.ok);
  assert.equal(avecOption.valeur.prixTotal, 161.2); // 111,20 + 50 plein tarif
  assert.equal(avecOption.valeur.prixPlein, 189);

  // Une autre formule n'est pas concernée.
  const autre = await calculerPrix("pack-concession-luxe", "BERLINE", []);
  assert.ok(autre.ok);
  assert.equal(autre.valeur.prixTotal, 199);
  assert.equal(autre.valeur.promotion, null);
});

test("hors de ses dates, une promotion ne s'applique pas", async () => {
  // Le cas qui justifie les dates : préparer une opération à l'avance sans
  // qu'elle fuite, et ne pas avoir à penser à l'arrêter.
  const programmee = await promotion({ valeur: 50, debut: DANS_UNE_SEMAINE() });
  const plein = await calculerPrix("pack-concession", "BERLINE", []);
  assert.ok(plein.ok);
  assert.equal(plein.valeur.prixTotal, 139);
  assert.equal(etatPromotion({ ...programmee, valeur: 50 }), "PROGRAMMEE");

  await db.promotion.update({
    where: { id: programmee.id },
    data: { debut: IL_Y_A_UNE_SEMAINE(), fin: IL_Y_A_UNE_SEMAINE() },
  });
  const expire = await calculerPrix("pack-concession", "BERLINE", []);
  assert.ok(expire.ok);
  assert.equal(expire.valeur.prixTotal, 139);

  // Dates ouvertes mais interrupteur baissé : le prix plein revient aussi.
  await db.promotion.update({ where: { id: programmee.id }, data: { debut: null, fin: null, actif: false } });
  const suspendue = await calculerPrix("pack-concession", "BERLINE", []);
  assert.ok(suspendue.ok);
  assert.equal(suspendue.valeur.prixTotal, 139);

  await db.promotion.update({ where: { id: programmee.id }, data: { actif: true } });
  const active = await calculerPrix("pack-concession", "BERLINE", []);
  assert.ok(active.ok);
  assert.equal(active.valeur.prixTotal, 69.5);
});

test("deux promotions applicables : la plus avantageuse, jamais le cumul", async () => {
  // Additionner les deux remiserait 41 % sans que personne l'ait décidé.
  await promotion({ packId: "pack-concession", nom: "Formule", valeur: 20 });
  await promotion({ packId: null, nom: "Catalogue", type: "MONTANT", valeur: 30 });

  const prix = await calculerPrix("pack-concession", "BERLINE", []);
  assert.ok(prix.ok);
  assert.equal(prix.valeur.prixTotal, 109); // 139 - 30, la meilleure des deux
  assert.equal(prix.valeur.promotion?.nom, "Catalogue");

  // Sur une formule plus chère, le pourcentage reprend l'avantage.
  const luxe = await calculerPrix("pack-concession-luxe", "BERLINE", []);
  assert.ok(luxe.ok);
  assert.equal(luxe.valeur.prixTotal, 169); // seule la promotion du catalogue s'applique
});

test("une remise ne descend jamais sous zéro et plafonne à 100 %", async () => {
  // Une valeur saisie de travers ne doit pas produire un prix négatif, ni
  // une facture que l'on devrait expliquer.
  const regle = (valeur: number, type: "POURCENT" | "MONTANT"): ReglePromotion => ({
    id: "r",
    packId: null,
    nom: "Test",
    mention: null,
    type,
    valeur,
    debut: null,
    fin: null,
    actif: true,
  });
  assert.equal(meilleurePromotion(100, [regle(300, "MONTANT")], "p")?.prix, 0);
  assert.equal(meilleurePromotion(100, [regle(150, "POURCENT")], "p")?.prix, 0);
  assert.equal(mentionPromotion(regle(15.5, "MONTANT")), "-15,5 €");
});

test("la promotion reste sur la facture après la fin de l'opération", async () => {
  // Sans ses champs figés, une opération terminée disparaîtrait des
  // factures qu'elle a remisées : la ligne de prestation afficherait un
  // tarif que le client n'a jamais vu.
  const promo = await promotion({ packId: "pack-concession", nom: "Offre de lancement", valeur: 20 });
  const rdv = await pretAEncaisser();
  assert.equal(rdv.prixTotal, 111.2);
  assert.equal(rdv.promotionNom, "Offre de lancement");
  assert.equal(rdv.promotionMontant, 27.8);

  assert.ok((await appliquerActionWorkflow(rdv, { type: "CONFIRMER_PAIEMENT" })).ok);
  // L'opération est supprimée : la facture doit continuer de l'expliquer.
  await db.promotion.delete({ where: { id: promo.id } });

  const facture = (await factureParId(rdv.id))!;
  const lignes = lignesFacture(facture);
  assert.equal(lignes[0].total, 139); // la formule à son tarif plein
  assert.equal(lignes[1].libelle, "Promotion Offre de lancement");
  assert.equal(lignes[1].total, -27.8);
  // La somme des lignes retombe sur le total : c'est ce qui rend la facture
  // défendable.
  assert.equal(Math.round(lignes.reduce((s, l) => s + l.total, 0) * 100) / 100, facture.prixTotal);
});

test("le site public annonce le prix remisé, le prix plein barré à côté", async () => {
  // Le site et la réservation doivent dire la même chose : c'est le même
  // calcul qui sert les deux.
  await promotion({ packId: "pack-concession", nom: "Offre de lancement", valeur: 20 });
  const prestations = await prestationsPubliques();
  const concession = prestations.find((p) => p.packId === "pack-concession")!;
  const berline = concession.tarifs.find((t) => t.categorie === "BERLINE")!;
  assert.equal(berline.prixPlein, 139);
  assert.equal(berline.prix, 111.2);
  assert.equal(concession.promotion?.mention, "-20 %");
  assert.equal(concession.promotion?.nom, "Offre de lancement");

  const luxe = prestations.find((p) => p.packId === "pack-concession-luxe")!;
  assert.equal(luxe.promotion, null);
  assert.equal(luxe.tarifs.every((t) => t.prix === t.prixPlein), true);
});

/*
 * Le prix négocié : « je vous fais 180 » doit pouvoir s'écrire tel quel.
 */

test("un prix négocié remplace la grille, au-dessus comme en dessous", async () => {
  const client = await clientAvecVehicule();
  const commun = {
    clientId: client.id,
    vehiculeId: client.vehicules[0].id,
    adresseId: client.adresses[0].id,
    packId: "pack-concession",
  };

  const dessus = await creerRendezVous({
    ...commun,
    dateHeure: dateParis(prochain(1), "08:30"),
    prixNegocie: 180,
  });
  assert.ok(dessus.ok, !dessus.ok ? dessus.erreur : "");
  assert.equal(dessus.ok && Number(dessus.valeur.prixTotal), 180);
  // L'acompte suit le prix réellement convenu, pas celui de la grille.
  assert.equal(dessus.ok && Number(dessus.valeur.acompte), 18);
  // Ni remise ni promotion : le prix négocié EST le prix, le présenter
  // comme une faveur en plus ferait compter deux fois la même chose.
  assert.equal(dessus.ok && Number(dessus.valeur.remisePourcent), 0);
  assert.equal(dessus.ok && Number(dessus.valeur.remiseMontant), 0);
  assert.equal(dessus.ok && Number(dessus.valeur.promotionMontant), 0);
  // Et la trace dit d'où l'on partait.
  assert.match(
    dessus.ok ? JSON.stringify(dessus.valeur.historique) : "",
    /Prix fixé à 180.00 €/
  );

  const dessous = await creerRendezVous({
    ...commun,
    dateHeure: dateParis(prochain(2), "08:30"),
    prixNegocie: 100,
  });
  assert.ok(dessous.ok, !dessous.ok ? dessous.erreur : "");
  assert.equal(dessous.ok && Number(dessous.valeur.prixTotal), 100);
});

test("un prix négocié qui ne couvre pas les options est refusé", async () => {
  const client = await clientAvecVehicule();
  const option = await db.option.findFirstOrThrow({ where: { actif: true } });

  const refus = await creerRendezVous({
    clientId: client.id,
    vehiculeId: client.vehicules[0].id,
    adresseId: client.adresses[0].id,
    packId: "pack-concession",
    dateHeure: dateParis(prochain(1), "08:30"),
    optionIds: [option.id],
    prixNegocie: Number(option.prix) - 1,
  });
  assert.equal(refus.ok, false);
  assert.match(refus.ok ? "" : refus.erreur, /couvrir au moins les options/);
});

test("sans prix négocié, la remise en pourcentage continue de s'appliquer", async () => {
  const client = await clientAvecVehicule();
  const resultat = await creerRendezVous({
    clientId: client.id,
    vehiculeId: client.vehicules[0].id,
    adresseId: client.adresses[0].id,
    packId: "pack-concession",
    dateHeure: dateParis(prochain(1), "08:30"),
    remisePourcent: 10,
  });
  assert.ok(resultat.ok, !resultat.ok ? resultat.erreur : "");
  assert.equal(resultat.ok && Number(resultat.valeur.remisePourcent), 10);
  assert.ok(resultat.ok && Number(resultat.valeur.remiseMontant) > 0);
});
