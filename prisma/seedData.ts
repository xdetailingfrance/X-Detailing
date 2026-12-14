// Jeu de DÉMONSTRATION (jamais de vraies données) : opérateurs, comptes,
// clients, rendez-vous de la semaine et devis. Tous les identifiants
// commencent par « demo- » et les e-mails se terminent par
// « @demo.xdetailing.fr », pour qu'on puisse toujours les distinguer des
// données réelles et les supprimer d'un coup (supprimerDemo).
import type { PrismaClient } from "../src/generated/prisma/client";
import { hashMotDePasse } from "../src/lib/auth";
import { dateParis, decalerJour, jourParis } from "../src/lib/heure";
import { photosInitiales } from "../src/lib/types";
import { semerCatalogue } from "./catalogue";

export const MOT_DE_PASSE_DEMO = "xdetailing-demo-2024";
export const DOMAINE_DEMO = "demo.xdetailing.fr";

const historique = (libelle: string) => [{ horodatage: new Date().toISOString(), libelle }];

/*
 * L'espace professionnel de démonstration.
 *
 * Il existe pour un rendez-vous commercial : on ouvre l'espace devant le
 * prospect et il voit son propre métier, pas une page vide. La société, les
 * prix, les véhicules et les factures sont inventés de bout en bout — aucune
 * donnée réelle, aucun SIRET attribué à quelqu'un.
 *
 * Marquée « demo: true », elle est exclue de tous les totaux B2B : un chiffre
 * d'affaires de démonstration qui remonterait dans la comptabilité serait
 * pire qu'inutile.
 */
async function semerEspacePro(db: PrismaClient, hash: string) {
  const aujourdhui = jourParis(new Date());

  const client = await db.client.upsert({
    where: { id: "demo-client-concession" },
    update: {},
    create: {
      id: "demo-client-concession",
      prenom: "Service",
      nom: "Atelier",
      telephone: "0556000000",
      email: `atelier@${DOMAINE_DEMO}`,
    },
  });

  await db.adresse.upsert({
    where: { id: "demo-adresse-concession" },
    update: {},
    create: {
      id: "demo-adresse-concession",
      clientId: client.id,
      libelle: "Atelier — parc de livraison",
      adresse: "15 avenue de l'Automobile",
      ville: "Mérignac",
      codePostal: "33700",
      latitude: 44.8333,
      longitude: -0.6333,
      contactSurPlace: "Sandra, accueil atelier — 05 56 00 00 00",
      instructions: "Entrer par le portail livraisons, les clés sont au tableau de l'atelier.",
    },
  });

  const entreprise = await db.entreprise.upsert({
    where: { id: "demo-entreprise-concession" },
    update: {},
    create: {
      id: "demo-entreprise-concession",
      clientId: client.id,
      raisonSociale: "Concession Démo Sud-Ouest",
      // SIRET volontairement impossible : que personne ne puisse le
      // confondre avec celui d'une vraie société.
      siret: "00000000000000",
      tvaIntra: "FR00000000000",
      adresseSiege: "15 avenue de l'Automobile",
      codePostalSiege: "33700",
      villeSiege: "Mérignac",
      emailFacturation: `facturation@${DOMAINE_DEMO}`,
      telephone: "0556000000",
      statut: "ACTIVE",
      demo: true,
    },
  });

  const comptesPro = [
    {
      id: "demo-user-pro-responsable",
      email: `responsable.pro@${DOMAINE_DEMO}`,
      nom: "Sandra — responsable atelier",
      role: "PRO_RESPONSABLE" as const,
    },
    {
      id: "demo-user-pro-utilisateur",
      email: `atelier.pro@${DOMAINE_DEMO}`,
      nom: "Thomas — réception",
      role: "PRO_UTILISATEUR" as const,
    },
    {
      id: "demo-user-pro-comptable",
      email: `comptable.pro@${DOMAINE_DEMO}`,
      nom: "Cabinet Démo",
      role: "PRO_COMPTABLE" as const,
    },
  ];
  for (const c of comptesPro) {
    await db.utilisateur.upsert({
      where: { id: c.id },
      update: {},
      create: { ...c, passwordHash: hash, entrepriseId: entreprise.id },
    });
  }

  const contrat = await db.contrat.upsert({
    where: { id: "demo-contrat-concession" },
    update: {},
    create: {
      id: "demo-contrat-concession",
      entrepriseId: entreprise.id,
      version: 1,
      statut: "ACTIF",
      dateDebut: dateParis(decalerJour(aujourdhui, -120), "08:00"),
      dateFin: dateParis(decalerJour(aujourdhui, 245), "08:00"),
      dureeMois: 12,
      tacitReconduction: true,
      preavisJours: 30,
      modeValidation: "AUTOMATIQUE",
      delaiMinHeures: 24,
      horizonJours: 21,
      annulationGratuiteHeures: 12,
      annulationPourcent: 0,
      releveMensuel: true,
      echeanceJours: 30,
      tauxTva: 0.2,
      volumeMensuel: 20,
      tamponTrajetMinutes: 0,
      signeLe: dateParis(decalerJour(aujourdhui, -118), "10:00"),
      signataire: "Sandra — responsable atelier",
    },
  });

  // La grille du cahier des charges : 90 € l'intérieur, 110 € les deux.
  const packs = await db.pack.findMany({ orderBy: { dureeMinMinutes: "asc" }, take: 2 });
  const tarifs = packs.map((pack, index) => ({
    id: `demo-tarif-${index}`,
    contratId: contrat.id,
    packId: pack.id,
    categorie: null,
    prixHt: index === 0 ? 90 : 110,
    dureeMinutes: pack.dureeMinMinutes,
  }));
  for (const t of tarifs) {
    await db.tarifContrat.upsert({ where: { id: t.id }, update: {}, create: t });
  }

  // Quatre véhicules, la quantité qu'une concession confie en une semaine.
  const vehicules = [
    { id: "demo-vehicule-pro-1", immatriculation: "GA-204-TR", marque: "Nissan", modele: "Juke", categorie: "SUV" as const },
    { id: "demo-vehicule-pro-2", immatriculation: "FD-918-LM", marque: "Renault", modele: "Clio V", categorie: "CITADINE" as const },
    { id: "demo-vehicule-pro-3", immatriculation: "EV-551-QS", marque: "Peugeot", modele: "3008", categorie: "SUV" as const },
    { id: "demo-vehicule-pro-4", immatriculation: "HB-073-ZK", marque: "Dacia", modele: "Sandero", categorie: "CITADINE" as const },
  ];
  for (const v of vehicules) {
    await db.vehicule.upsert({ where: { id: v.id }, update: {}, create: { ...v, clientId: client.id } });
  }

  const tarifPrincipal = tarifs[tarifs.length - 1];
  const ttc = Math.round(tarifPrincipal.prixHt * (1 + 0.2) * 100) / 100;
  const tva = Math.round((ttc - tarifPrincipal.prixHt) * 100) / 100;

  /*
   * Les rendez-vous tombent sur des jours ouvrés : samedi et dimanche ont
   * leurs propres horaires, et une démonstration qui affiche un départ de
   * 8 h 30 un samedi montre une journée qui n'existe pas.
   */
  const jourOuvre = (decalage: number) => {
    let jour = decalerJour(aujourdhui, decalage);
    while ([0, 6].includes(new Date(`${jour}T12:00:00.000Z`).getUTCDay())) {
      jour = decalerJour(jour, decalage < 0 ? -1 : 1);
    }
    return jour;
  };

  const rdvsPro = [
    { id: "demo-rdv-pro-1", vehiculeId: "demo-vehicule-pro-1", jours: -9, heure: "08:30", statut: "TERMINE" as const, facture: "PRO-DEMO-000101", regle: ttc },
    { id: "demo-rdv-pro-2", vehiculeId: "demo-vehicule-pro-2", jours: -8, heure: "11:30", statut: "TERMINE" as const, facture: "PRO-DEMO-000102", regle: 0 },
    { id: "demo-rdv-pro-3", vehiculeId: "demo-vehicule-pro-3", jours: -2, heure: "08:30", statut: "TERMINE" as const, facture: "PRO-DEMO-000103", regle: 0 },
    { id: "demo-rdv-pro-4", vehiculeId: "demo-vehicule-pro-4", jours: 2, heure: "11:30", statut: "CONFIRME" as const, facture: null, regle: 0 },
  ];
  for (const r of rdvsPro) {
    await db.rendezVous.upsert({
      where: { id: r.id },
      update: {},
      create: {
        id: r.id,
        clientId: client.id,
        vehiculeId: r.vehiculeId,
        adresseId: "demo-adresse-concession",
        packId: tarifPrincipal.packId,
        categorieVehicule: "SUV",
        secteurId: "secteur-bordeaux-centre",
        operateurId: "demo-operateur-mathieu",
        dateHeure: dateParis(jourOuvre(r.jours), r.heure),
        dureeMinutes: tarifPrincipal.dureeMinutes,
        prixTotal: ttc,
        prixHt: tarifPrincipal.prixHt,
        montantTva: tva,
        tauxTva: 0.2,
        acompte: 0,
        statut: r.statut,
        source: "ESPACE_PRO",
        entrepriseId: entreprise.id,
        contratId: contrat.id,
        reserveParId: "demo-user-pro-responsable",
        pretPour: "14:00",
        contactSurPlace: "Sandra, accueil atelier",
        emplacementCles: "Tableau de l'atelier",
        numeroFacture: r.facture,
        dateEcheance: r.facture ? dateParis(decalerJour(jourOuvre(r.jours), 30), "12:00") : null,
        statutPaiement: r.facture ? (r.regle >= ttc ? "PAYEE" : "A_PAYER") : null,
        suiviToken: `${r.id}-suivi`,
        photosAvant: photosInitiales(),
        photosApres: photosInitiales(),
        historique: historique("Rendez-vous professionnel de démonstration."),
      },
    });
    if (r.regle > 0) {
      await db.paiementFacture.upsert({
        where: { id: `${r.id}-paiement` },
        update: {},
        create: {
          id: `${r.id}-paiement`,
          rendezVousId: r.id,
          montant: r.regle,
          date: dateParis(decalerJour(jourOuvre(r.jours), 20), "12:00"),
          moyen: "VIREMENT",
          reference: r.facture,
          saisiPar: `directeur@${DOMAINE_DEMO}`,
        },
      });
    }
  }

  return { entreprise: entreprise.raisonSociale, comptes: comptesPro.map((c) => c.email), vehicules: vehicules.length };
}

export async function semerDemo(db: PrismaClient) {
  await semerCatalogue(db);
  const hash = await hashMotDePasse(MOT_DE_PASSE_DEMO);

  const operateurs = [
    { id: "demo-operateur-mathieu", prenom: "Mathieu", nom: "Caumeil", telephone: "0600000000", secteurId: "secteur-bordeaux-centre", adresseDomicile: "1 place de la Bourse, Bordeaux", latitudeDomicile: 44.8412, longitudeDomicile: -0.5698,kangooImmatriculation: "XD-001-OS" },
    { id: "demo-operateur-karim", prenom: "Karim", nom: "B.", telephone: "0611111111", secteurId: "secteur-bordeaux-centre", adresseDomicile: "12 rue Sainte-Catherine, Bordeaux", latitudeDomicile: 44.8378, longitudeDomicile: -0.5742, kangooImmatriculation: "AB-123-CD" },
    { id: "demo-operateur-sofia", prenom: "Sofia", nom: "M.", telephone: "0622222222", secteurId: "secteur-bordeaux-centre", adresseDomicile: "5 quai des Chartrons, Bordeaux", latitudeDomicile: 44.8521, longitudeDomicile: -0.5705, kangooImmatriculation: "EF-456-GH" },
    { id: "demo-operateur-yanis", prenom: "Yanis", nom: "T.", telephone: "0633333333", secteurId: "secteur-bordeaux-rive-droite", adresseDomicile: "20 avenue Thiers, Bordeaux", latitudeDomicile: 44.8457, longitudeDomicile: -0.5527, kangooImmatriculation: "IJ-789-KL" },
  ];
  for (const o of operateurs) {
    await db.operateur.upsert({ where: { id: o.id }, update: {}, create: { ...o, heureDebut: "07:45", heureFin:"18:00" } });
  }

  const comptes = [
    { id: "demo-user-directeur", email: `directeur@${DOMAINE_DEMO}`, role: "OWNER" as const, operateurId: "demo-operateur-mathieu" },
    { id: "demo-user-responsable", email: `responsable@${DOMAINE_DEMO}`, role: "RESPONSABLE" as const, operateurId: null },
    { id: "demo-user-commercial", email: `commercial@${DOMAINE_DEMO}`, role: "COMMERCIAL" as const, operateurId:null },
    { id: "demo-user-comptable", email: `comptable@${DOMAINE_DEMO}`, role: "COMPTABLE" as const, operateurId: null },
    { id: "demo-user-karim", email: `karim@${DOMAINE_DEMO}`, role: "OPERATEUR" as const, operateurId: "demo-operateur-karim" },
    { id: "demo-user-sofia", email: `sofia@${DOMAINE_DEMO}`, role: "OPERATEUR" as const, operateurId: "demo-operateur-sofia" },
    { id: "demo-user-yanis", email: `yanis@${DOMAINE_DEMO}`, role: "OPERATEUR" as const, operateurId: "demo-operateur-yanis" },
  ];
  for (const c of comptes) {
    await db.utilisateur.upsert({ where: { id: c.id }, update: {}, create: { ...c, passwordHash: hash } });
  }

  const clients = [
    {
      id: "demo-client-julien",
      prenom: "Julien",
      nom: "Dupont",
      telephone: "0700000000",
      email: "julien.dupont@example.com",
      adresse: { id: "demo-adresse-julien", libelle: "Domicile", adresse: "18 cours Victor Hugo", ville: "Bordeaux", codePostal: "33000", latitude: 44.8356, longitude: -0.5721 },
      vehicule: { id: "demo-vehicule-julien", categorie: "BERLINE" as const, marque: "Peugeot", modele: "308", immatriculation: "AA-111-BB" },
    },
    {
      id: "demo-client-nadia",
      prenom: "Nadia",
      nom: "Leroy",
      telephone: "0711111111",
      email: "nadia.leroy@example.com",
      adresse: { id: "demo-adresse-nadia", libelle: "Bureau", adresse: "45 avenue Thiers", ville: "Bordeaux", codePostal: "33100", latitude: 44.8462, longitude: -0.5489 },
      vehicule: { id: "demo-vehicule-nadia", categorie: "SUV" as const, marque: "Peugeot", modele: "3008", immatriculation: "CC-222-DD" },
    },
  ];
  for (const { adresse, vehicule, ...client } of clients) {
    await db.client.upsert({
      where: { id: client.id },
      update: {},
      create: { ...client, adresses: { create: adresse }, vehicules: { create: vehicule } },
    });
  }

  // Planning de la semaine, dates relatives à aujourd'hui (heure de Paris).
  const aujourdhui = jourParis(new Date());
  const rdvs = [
    { id: "demo-rdv-julien-j0", client: clients[0], pack: "pack-concession", operateurId: "demo-operateur-mathieu", jours: 0, heure: "14:00", statut: "CONFIRME" as const },
    { id: "demo-rdv-karim-j0", client: clients[1], pack: "pack-concession-luxe", operateurId: "demo-operateur-karim", jours: 0, heure: "09:00", statut: "CONFIRME" as const },
    { id: "demo-rdv-sofia-j1", client: clients[0], pack: "pack-concession", operateurId: "demo-operateur-sofia",jours: 1, heure: "10:00", statut: "CONFIRME" as const },
    { id: "demo-rdv-yanis-j1", client: clients[1], pack: "pack-concession-luxe", operateurId: "demo-operateur-yanis", jours: 1, heure: "15:00", statut: "CONFIRME" as const },
    { id: "demo-rdv-mathieu-j2", client: clients[1], pack: "pack-concession-luxe", operateurId: "demo-operateur-mathieu", jours: 2, heure: "11:30", statut: "CONFIRME" as const },
    { id: "demo-rdv-karim-j3", client: clients[0], pack: "pack-concession", operateurId: "demo-operateur-karim",jours: 3, heure: "15:00", statut: "CONFIRME" as const },
    { id: "demo-rdv-non-affecte-j4", client: clients[1], pack: "pack-concession-luxe", operateurId: null, jours:4, heure: "15:00", statut: "EN_ATTENTE" as const },
  ];
  for (const r of rdvs) {
    const pack = await db.pack.findUniqueOrThrow({ where: { id: r.pack }, include: { tarifs: true } });
    const prix = pack.tarifs.find((t) => t.categorie === r.client.vehicule.categorie)!.prix.toNumber();
    await db.rendezVous.upsert({
      where: { id: r.id },
      update: {},
      create: {
        id: r.id,
        clientId: r.client.id,
        vehiculeId: r.client.vehicule.id,
        adresseId: r.client.adresse.id,
        packId: pack.id,
        categorieVehicule: r.client.vehicule.categorie,
        secteurId: r.client.adresse.codePostal === "33100" ? "secteur-bordeaux-rive-droite" : "secteur-bordeaux-centre",
        operateurId: r.operateurId,
        dateHeure: dateParis(decalerJour(aujourdhui, r.jours), r.heure),
        dureeMinutes: pack.dureeMinMinutes,
        prixTotal: prix,
        acompte: Math.round(prix * 10) / 100,
        statut: r.statut,
        source: "TELEPHONE",
        suiviToken: `${r.id}-suivi`,
        photosAvant: photosInitiales(),
        photosApres: photosInitiales(),
        historique: historique(r.operateurId ? "Rendez-vous de démonstration créé et affecté." : "Rendez-vous de démonstration créé, en attente d'affectation."),
      },
    });
  }

  const devis = [
    {
      id: "demo-devis-claire",
      token: "demo-devis-claire-jeton",
      typeClient: "PARTICULIER" as const,
      nomClient: "Claire Martin",
      telephoneClient: "0688888888",
      emailClient: "claire.martin@example.com",
      raisonSociale: null,
      adresse: "42 avenue Jean Jaurès",
      ville: "Bordeaux",
      vehiculeDescription: "Renault Clio",
      categorieVehicule: "CITADINE" as const,
      packId: "pack-concession-luxe",
      optionIds: [],
      prixTotal: 189,
      acompte: 18.9,
      statut: "ENVOYE" as const,
      envoyeAt: new Date(),
    },
    {
      id: "demo-devis-nicolas",
      token: "demo-devis-nicolas-jeton",
      typeClient: "PRO" as const,
      nomClient: "Nicolas Perrin",
      telephoneClient: "0699999999",
      emailClient: "n.perrin@example.com",
      raisonSociale: "Garage Perrin SARL",
      adresse: "8 rue de la Part-Dieu",
      ville: "Bordeaux",
      vehiculeDescription: "Audi Q5",
      categorieVehicule: "SUV" as const,
      packId: "pack-concession-luxe",
      optionIds: ["option-poils-animaux"],
      prixTotal: 234,
      acompte: 23.4,
      statut: "ACCEPTE" as const,
      envoyeAt: new Date(),
      consulteAt: new Date(),
      accepteAt: new Date(),
    },
  ];
  for (const d of devis) {
    await db.devis.upsert({
      where: { id: d.id },
      update: {},
      create: { ...d, creeParUtilisateurId: "demo-user-commercial", historique: historique("Devis de démonstration créé.") },
    });
  }

  const espacePro = await semerEspacePro(db, hash);

  return { operateurs: operateurs.length, comptes: comptes.map((c) => c.email), clients: clients.length, rendezVous: rdvs.length, devis: devis.length, espacePro };
}

// Supprime toutes les données de démonstration (identifiants « demo- »),
// sans toucher aux données réelles ni au catalogue.
export async function supprimerDemo(db: PrismaClient) {
  const demo = { startsWith: "demo-" };
  // Un vrai RDV confié à un opérateur de démo est conservé, sans opérateur.
  await db.rendezVous.updateMany({ where: { operateurId: demo, NOT: { id: demo } }, data: { operateurId: null }});
  await db.affectationCandidat.deleteMany({ where: { operateurId: demo } });
  // L'espace professionnel de démonstration part avec le reste, dans
  // l'ordre des dépendances : règlements, puis tarifs et contrat, puis la
  // société — les rendez-vous et le client suivent plus bas avec les autres.
  await db.paiementFacture.deleteMany({ where: { rendezVousId: demo } });
  await db.notificationPro.deleteMany({ where: { utilisateurId: demo } });
  await db.tarifContrat.deleteMany({ where: { contratId: demo } });
  await db.supplementContrat.deleteMany({ where: { contratId: demo } });
  await db.sms.deleteMany({ where: { rendezVousId: demo } });
  await db.devis.deleteMany({ where: { OR: [{ id: demo }, { creeParUtilisateurId: demo }] } });
  await db.rendezVous.deleteMany({ where: { OR: [{ id: demo }, { clientId: demo }] } });
  await db.vehicule.deleteMany({ where: { OR: [{ id: demo }, { clientId: demo }] } });
  await db.adresse.deleteMany({ where: { OR: [{ id: demo }, { clientId: demo }] } });
  await db.contrat.deleteMany({ where: { OR: [{ id: demo }, { entrepriseId: demo }] } });
  await db.invitation.deleteMany({ where: { entrepriseId: demo } });
  await db.utilisateur.deleteMany({ where: { OR: [{ id: demo }, { entrepriseId: demo }] } });
  await db.entreprise.deleteMany({ where: { id: demo } });
  await db.client.deleteMany({ where: { id: demo } });
  await db.operateur.deleteMany({ where: { id: demo } });
}

