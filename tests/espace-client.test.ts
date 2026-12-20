/*
 * Espace d'un particulier : le compte prouvé par code, et le cloisonnement.
 *
 * DATABASE_URL doit désigner une base dont le nom contient « test ».
 */
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import { NextRequest } from "next/server";
import { trouverOuCreerClient } from "@/lib/clients";
import { changerMotDePasse, confirmerInscription, demanderInscription, demanderNouveauMotDePasse, supprimerCompte } from "@/lib/comptesClient";
import { db } from "@/lib/db";
import { accueilClient, annulerAvantPaiement, detailClient, ficheDuCompte, noterLavage, payerSolde, reprendrePaiement, suiviClient, type CompteClient } from "@/lib/espaceClient";
import { verifierSolde } from "@/lib/paiement";
import { jetonMobile } from "@/lib/sessionMobile";
import { proxy } from "@/proxy";

if (!/test/.test(process.env.DATABASE_URL ?? "")) {
  throw new Error("Les tests exigent une base de test : DATABASE_URL doit contenir « test ».");
}
process.env.SESSION_SECRET ??= "secret-de-test-uniquement";
process.env.DISABLE_AUTH = "false";
Object.assign(process.env, { NODE_ENV: "development" });
delete process.env.BREVO_API_KEY;

const DOMAINE = "@espace-client.test";
const ADA = `ada_l${DOMAINE}`;
const MOT_DE_PASSE = "un-mot-de-passe-long";
const PACK = "pack-espace-client-test";

// Sans messagerie, le code s'écrit dans la console en développement.
const codes: string[] = [];
const info = console.info;
let faux: Server;
const sessions = new Map<string, { payment_status: string; status: string; metadata?: Record<string, string> }>();

async function nettoyer() {
  await db.rendezVous.deleteMany({ where: { packId: PACK } });
  await db.utilisateur.deleteMany({ where: { email: { endsWith: DOMAINE } } });
  await db.codeCompte.deleteMany({ where: { email: { endsWith: DOMAINE } } });
  await db.client.deleteMany({ where: { nom: "EspaceClientTest" } });
  await db.pack.deleteMany({ where: { id: PACK } });
}

before(async () => {
  console.info = (t: string) => void codes.push(/: (\d{6})$/.exec(t)?.[1] ?? "");
  // Un Stripe de façade : seul l'état des sessions compte ici.
  faux = createServer((q, r) => {
    const [, id, action] = /sessions\/(\w+)(?:\/(\w+))?/.exec(q.url ?? "") ?? [];
    const session = sessions.get(id ?? "");
    r.setHeader("content-type", "application/json");
    if (action === "expire") {
      if (session?.status !== "open") {
        r.statusCode = 400;
        return r.end(JSON.stringify({ error: { message: "déjà close", type: "invalid_request_error" } }));
      }
      session.status = "expired";
    }
    r.end(JSON.stringify({ id, object: "checkout.session", url: "https://stripe.test/payer", ...session }));
  });
  await new Promise<void>((ok) => faux.listen(0, "127.0.0.1", ok));
  process.env.STRIPE_SECRET_KEY = "sk_test_facade";
  process.env.STRIPE_API_HOST = `http://127.0.0.1:${(faux.address() as { port: number }).port}`;
  await nettoyer();
  await db.pack.create({ data: { id: PACK, nom: "Test", dureeMinMinutes: 60, dureeMaxMinutes: 90 } });
});
after(async () => {
  console.info = info;
  faux.closeAllConnections();
  faux.close();
  await nettoyer();
  await db.$disconnect();
});

const inscription = (email: string, telephone = "06 00 00 00 01") => ({ prenom: "Ada", nom: "EspaceClientTest", telephone, email, motDePasse: MOT_DE_PASSE });
async function ouvrir(email: string, telephone?: string) {
  assert.equal((await demanderInscription(inscription(email, telephone))).ok, true);
  const r = await confirmerInscription({ email, code: codes.at(-1) });
  assert.ok(r.ok);
  return r.valeur as CompteClient;
}
async function lavage(email: string | null, champs: Record<string, unknown> = {}) {
  const client = await db.client.create({
    data: {
      prenom: "X", nom: "EspaceClientTest", telephone: "0600000001", email,
      adresses: { create: { adresse: "1 rue du Test", ville: "Bordeaux" } },
      vehicules: { create: { categorie: "SUV" } },
    },
    include: { adresses: true, vehicules: true },
  });
  return db.rendezVous.create({
    data: {
      clientId: client.id, adresseId: client.adresses[0].id, vehiculeId: client.vehicules[0].id, packId: PACK,
      categorieVehicule: "SUV", dateHeure: new Date("2030-01-07T08:30:00Z"), dureeMinutes: 60, prixTotal: 100, acompte: 10,
      suiviToken: `jeton-${Math.random()}`, photosAvant: [], photosApres: [], historique: [], ...champs,
    },
  });
}
let ada: CompteClient;

test("le compte n'existe qu'une fois l'adresse prouvée", async () => {
  await demanderInscription(inscription(ADA));
  assert.equal(await db.utilisateur.count({ where: { email: ADA } }), 0);
  const code = codes.at(-1)!;
  const mauvais = code === "000000" ? "000001" : "000000";
  assert.equal((await confirmerInscription({ email: ADA, code: mauvais })).ok, false);
  const r = await confirmerInscription({ email: ADA.toUpperCase(), code });
  assert.ok(r.ok);
  assert.equal(r.valeur.role, "CLIENT");
  ada = r.valeur as CompteClient;
  assert.equal((await confirmerInscription({ email: ADA, code })).ok, false, "un code ne sert qu'une fois");
});

test("cinq essais ferment un code, même avec le bon ensuite", async () => {
  const email = `essais${DOMAINE}`;
  await demanderInscription(inscription(email));
  const code = codes.at(-1)!;
  const mauvais = code === "000000" ? "000001" : "000000";
  await Promise.all(Array.from({ length: 8 }, () => confirmerInscription({ email, code: mauvais })));
  assert.equal((await confirmerInscription({ email, code })).ok, false);
  assert.equal(await db.utilisateur.count({ where: { email } }), 0);
});

test("les envois sont plafonnés par adresse", async () => {
  const email = `envois${DOMAINE}`;
  for (let i = 0; i < 4; i++) assert.equal((await demanderInscription(inscription(email))).ok, true);
  const r = await demanderInscription(inscription(email));
  assert.equal(!r.ok && r.status, 429);
});

test("une adresse déjà prise répond pareil, sans code ni changement", async () => {
  const avant = codes.length;
  assert.deepEqual(await demanderInscription({ ...inscription(ADA), motDePasse: "mot-de-passe-voleur" }), { ok: true, valeur: null });
  assert.equal(codes.length, avant);
  assert.equal((await db.utilisateur.findUniqueOrThrow({ where: { email: ADA } })).passwordHash, ada.passwordHash);
});

test("le mot de passe oublié ne rouvre que les comptes de particuliers", async () => {
  const equipe = `equipe${DOMAINE}`;
  await db.utilisateur.create({ data: { email: equipe, role: "OWNER", passwordHash: "x" } });
  const avant = codes.length;
  assert.equal((await demanderNouveauMotDePasse({ email: equipe })).ok, true);
  assert.equal(codes.length, avant);

  await demanderNouveauMotDePasse({ email: ADA });
  const r = await changerMotDePasse({ email: ADA, code: codes.at(-1), motDePasse: "encore-plus-long-qu-avant" });
  assert.ok(r.ok);
  assert.notEqual(r.valeur.passwordHash, ada.passwordHash);
  ada = r.valeur as CompteClient;
});

test("l'historique : ses lavages, jamais ceux d'une adresse voisine ni du même téléphone", async () => {
  const sien = await lavage(ADA.toUpperCase(), { statut: "TERMINE" });
  // « _ » est un joker pour ILIKE : cette adresse ne doit pas passer.
  const voisin = await lavage(`adaxl${DOMAINE}`, { statut: "TERMINE" });
  const memeTelephone = await lavage(null, { statut: "TERMINE" });
  const abandonne = await lavage(ADA, { statut: "ANNULE", acompteStatut: "EN_ATTENTE_PAIEMENT" });
  const accueil = await accueilClient(ada);
  assert.deepEqual(accueil.historique.map((l) => l.id), [sien.id]);
  assert.equal(accueil.aVenir.length, 0);
  assert.equal((await detailClient(ada, sien.id))?.id, sien.id);
  for (const autre of [voisin, memeTelephone]) {
    assert.equal(await detailClient(ada, autre.id), null);
    assert.equal(await reprendrePaiement(ada, autre.id), null);
    assert.equal(await annulerAvantPaiement(ada, autre.id), "introuvable");
  }
  assert.ok(abandonne);
});

test("réserver ouvre sa propre fiche, pas celle du même téléphone", async () => {
  const bob = await ouvrir(`bob${DOMAINE}`, "06 00 00 00 01");
  const { client } = await trouverOuCreerClient({
    prenom: "Victime", nom: "EspaceClientTest", telephone: "0600000001",
    adresse: { adresse: "1 rue du Test", ville: "Bordeaux", latitude: 44.8, longitude: -0.5 }, vehicule: { categorie: "SUV" },
  });
  const fiche = await ficheDuCompte(bob);
  assert.notEqual(fiche.id, client.id);
  assert.equal((await ficheDuCompte(bob)).id, fiche.id);
});

test("un compte ouvert au numéro d'un autre ne capte pas ses réservations du site", async () => {
  const telephone = "0600000077";
  const intrus = await ouvrir(`intrus${DOMAINE}`, telephone);
  const fiche = await ficheDuCompte(intrus);
  const saisie = {
    prenom: "Titulaire", nom: "EspaceClientTest", telephone,
    adresse: { adresse: "2 rue du Test", ville: "Bordeaux", latitude: 44.8, longitude: -0.5 }, vehicule: { categorie: "SUV" as const },
  };
  const sansEmail = await trouverOuCreerClient(saisie);
  assert.notEqual(sansEmail.client.id, fiche.id);
  const avecEmail = await trouverOuCreerClient({ ...saisie, email: `titulaire${DOMAINE}` });
  assert.notEqual(avecEmail.client.id, fiche.id);
  // Un client connu reste retrouvé, et le compte retrouve sa propre fiche.
  assert.equal((await trouverOuCreerClient(saisie)).client.id, sansEmail.client.id);
  assert.equal((await trouverOuCreerClient({ ...saisie, email: `INTRUS${DOMAINE}` })).client.id, fiche.id);
});

test("le direct : la position ne sort que pendant le trajet, et pour son client", async () => {
  // Sans coordonnées de destination : aucun appel au service d'itinéraires.
  const position = { positionLatitude: 44.85, positionLongitude: -0.6, positionAt: new Date(), stripeSessionId: null };
  const r = await lavage(ADA, { ...position, statut: "EN_ROUTE" });
  assert.equal((await suiviClient(ada, r.id))?.trajet?.latitude, 44.85);
  const autre = await lavage(`autre${DOMAINE}`, { ...position, statut: "EN_ROUTE" });
  assert.equal(await suiviClient(ada, autre.id), null);
  for (const statut of ["CONFIRME", "ARRIVE", "LAVAGE", "TERMINE", "ANNULE"] as const) {
    await db.rendezVous.update({ where: { id: r.id }, data: { statut } });
    assert.equal((await suiviClient(ada, r.id))?.trajet, null, statut);
  }
});

test("le direct : gestes cochés, mots de l'opérateur et note moyenne", async () => {
  await db.pack.update({ where: { id: PACK }, data: { description: "• Aspiration\n• Séchage" } });
  const r = await lavage(ADA, { statut: "LAVAGE", etapesFaites: ["Aspiration"], degatsConstates: ["Rayure"] });
  await db.messagePrestation.create({ data: { rendezVousId: r.id, texte: "Plus que les finitions." } });
  const d = await suiviClient(ada, r.id);
  assert.deepEqual(d?.etapes, [{ libelle: "Aspiration", faite: true }, { libelle: "Séchage", faite: false }]);
  assert.deepEqual(d?.messages.map((m) => m.texte), ["Plus que les finitions."]);
  assert.deepEqual(d?.degats, ["Rayure"]);
  assert.equal(d?.noteOperateur, null, "aucune note sans opérateur ni avis");
});

test("le solde : au bon moment, par son client, et clos seulement par Stripe", async () => {
  const r = await lavage(ADA, { statut: "LAVAGE", acompteStatut: "PAYE" });
  const payer = async (id = r.id) => payerSolde(ada, id, "http://localhost");
  assert.equal("status" in (await payer()) , true, "pas avant l'étape de paiement");
  await db.rendezVous.update({ where: { id: r.id }, data: { statut: "PAIEMENT" } });
  const autre = await lavage(`autre${DOMAINE}`, { statut: "PAIEMENT" });
  const refus = await payer(autre.id);
  assert.equal("status" in refus && refus.status, 404);

  assert.deepEqual(await payer(), { url: "https://stripe.test/payer" });
  const attente = await db.rendezVous.findUniqueOrThrow({ where: { id: r.id } });
  assert.equal(attente.statut, "PAIEMENT");
  assert.ok(attente.lienPaiementEnvoyeAt, "l'opérateur voit qu'un paiement est en route");

  const metadata = { type: "solde", rdvId: r.id };
  sessions.set("cs_solde", { payment_status: "unpaid", status: "open", metadata });
  await verifierSolde("cs_solde");
  assert.equal((await suiviClient(ada, r.id))?.statut, "PAIEMENT");
  sessions.set("cs_solde", { payment_status: "paid", status: "complete", metadata });
  await verifierSolde("cs_solde");
  await verifierSolde("cs_solde");
  const fini = await suiviClient(ada, r.id);
  assert.equal(fini?.statut, "TERMINE");
  assert.equal(fini?.resteAPayer, 0);
  assert.ok(fini?.numeroFacture);

  // Réglé en espèces entre-temps : le second paiement se voit au dossier, une fois.
  sessions.set("cs_double", { payment_status: "paid", status: "complete", metadata });
  await verifierSolde("cs_double");
  await verifierSolde("cs_double");
  assert.equal(await db.journalAudit.count({ where: { entiteId: r.id, action: "SOLDE_PAYE_EN_TROP" } }), 1);
  assert.equal((await suiviClient(ada, r.id))?.numeroFacture, fini?.numeroFacture);
});

test("la note : après le lavage, une seule fois, et par son client", async () => {
  const r = await lavage(ADA, { statut: "LAVAGE" });
  const noter = async (n: unknown, id = r.id) => (await noterLavage(ada, id, n)).ok;
  assert.equal(await noter(5), false);
  await db.rendezVous.update({ where: { id: r.id }, data: { statut: "TERMINE" } });
  assert.equal(await noter(6), false);
  assert.deepEqual((await Promise.all([noter(4), noter(5)])).filter(Boolean).length, 1);
  assert.equal(await noter(3), false);
  const autre = await lavage(`autre${DOMAINE}`, { statut: "TERMINE" });
  assert.equal(await noter(5, autre.id), false);
});

test("avant paiement : reprendre, annuler, ou constater que c'est payé", async () => {
  const attente = { statut: "EN_ATTENTE", acompteStatut: "EN_ATTENTE_PAIEMENT" };
  sessions.set("cs_a", { payment_status: "unpaid", status: "open" });
  const a = await lavage(ADA, { ...attente, stripeSessionId: "cs_a" });
  assert.deepEqual(await reprendrePaiement(ada, a.id), { etat: "A_PAYER", url: "https://stripe.test/payer" });
  assert.equal(await annulerAvantPaiement(ada, a.id), "ok");
  assert.equal(sessions.get("cs_a")!.status, "expired");
  assert.equal((await db.rendezVous.findUniqueOrThrow({ where: { id: a.id } })).statut, "ANNULE");

  sessions.set("cs_b", { payment_status: "paid", status: "complete" });
  const b = await lavage(ADA, { ...attente, stripeSessionId: "cs_b" });
  assert.equal(await annulerAvantPaiement(ada, b.id), "impossible");
  const apres = await detailClient(ada, b.id);
  assert.equal(apres?.statut, "CONFIRME");
  assert.equal(apres?.acompteRegle, 10);
});

test("un compte client n'atteint que son espace, et lui seul l'atteint", async () => {
  const appeler = async (chemin: string, compte: CompteClient) =>
    (await proxy(new NextRequest(`http://localhost${chemin}`, { headers: { authorization: `Bearer ${await jetonMobile(compte)}` } }))).status;
  assert.equal(await appeler("/api/client/accueil", ada), 200);
  for (const chemin of ["/api/clients", "/api/rendez-vous", "/api/direction/accueil", "/api/operateur/tournee", "/api/pro/reservations", "/api/packs", "/api/route-inconnue"]) {
    assert.equal(await appeler(chemin, ada), 403, chemin);
  }
  const equipe = (await db.utilisateur.findUniqueOrThrow({ where: { email: `equipe${DOMAINE}` } })) as CompteClient;
  assert.equal(await appeler("/api/client/accueil", equipe), 403);
  assert.equal(await appeler("/api/clients", equipe), 200);
});

test("supprimer son compte exige le mot de passe et garde les lavages", async () => {
  const avant = await db.rendezVous.count({ where: { packId: PACK } });
  assert.equal((await supprimerCompte(ada, "faux")).ok, false);
  assert.equal((await supprimerCompte(ada, "encore-plus-long-qu-avant")).ok, true);
  assert.equal(await db.utilisateur.count({ where: { email: ADA } }), 0);
  assert.equal(await db.rendezVous.count({ where: { packId: PACK } }), avant);
});

test("sans lavage prévu ni réalisé, supprimer son compte efface aussi la fiche", async () => {
  const email = `lou${DOMAINE}`;
  const lou = await ouvrir(email, "06 00 00 00 77");
  const annule = await lavage(email, { statut: "ANNULE" });
  await db.utilisateur.update({ where: { id: lou.id }, data: { clientId: annule.clientId } });
  assert.equal((await supprimerCompte({ ...lou, clientId: annule.clientId }, MOT_DE_PASSE)).ok, true);
  assert.equal(await db.client.count({ where: { id: annule.clientId } }), 0);

  const max = await ouvrir(`max${DOMAINE}`, "06 00 00 00 78");
  const prevu = await lavage(`max${DOMAINE}`, { statut: "CONFIRME" });
  await db.utilisateur.update({ where: { id: max.id }, data: { clientId: prevu.clientId } });
  assert.equal((await supprimerCompte({ ...max, clientId: prevu.clientId }, MOT_DE_PASSE)).ok, true);
  assert.equal(await db.client.count({ where: { id: prevu.clientId } }), 1);
});
