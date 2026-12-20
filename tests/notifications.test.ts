/*
 * Notifications de l'application : qui est prévenu, de quoi, et sur quel
 * téléphone. Expo est remplacé par un serveur de façade.
 *
 * DATABASE_URL doit désigner une base dont le nom contient « test ».
 */
import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import { NextRequest } from "next/server";
import { db, versRdv } from "@/lib/db";
import { marquerLues } from "@/lib/notificationsPro";
import { annoncerReservation, annoncerTournees, prevenirClientRdv, prevenirOperateurRdv, signalerApproche, transmettreMessage } from "@/lib/notificationsRdv";
import { enregistrerPaiement } from "@/lib/paiement";
import { inscrireAppareil, JETON_VALIDE, oublierAppareilsPerdus, pousser, retirerAppareil } from "@/lib/push";
import { jetonMobile } from "@/lib/sessionMobile";
import { proxy } from "@/proxy";

if (!/test/.test(process.env.DATABASE_URL ?? "")) {
  throw new Error("Les tests exigent une base de test : DATABASE_URL doit contenir « test ».");
}
process.env.SESSION_SECRET ??= "secret-de-test-uniquement";
process.env.DISABLE_AUTH = "false";
for (const cle of ["BREVO_API_KEY", "TWILIO_ACCOUNT_SID", "EXPO_ACCESS_TOKEN"]) delete process.env[cle];

const DOMAINE = "@notifications.test";
const PACK = "pack-notifications-test";
const jeton = (n: string) => `ExponentPushToken[${n.padEnd(22, "x")}]`;
type Envoi = { to: string; title: string; body?: string; data: { lien: string | null }; badge: number };
let envois: Envoi[] = [];
let recus: Record<string, unknown> = {};
let panne = false;
let faux: Server;
let client = "", operateur = "", autreOperateur = "", directeur = "", rdvId = "", operateurId = "", autreOperateurId = "";

async function nettoyer() {
  await db.rendezVous.deleteMany({ where: { packId: PACK } });
  await db.utilisateur.deleteMany({ where: { email: { endsWith: DOMAINE } } });
  await db.client.deleteMany({ where: { nom: "NotificationsTest" } });
  await db.operateur.deleteMany({ where: { nom: "NotificationsTest" } });
  await db.pack.deleteMany({ where: { id: PACK } });
}
const compte = (nom: string, role: "CLIENT" | "OPERATEUR" | "OWNER", champs = {}) =>
  db.utilisateur.create({ data: { email: `${nom}${DOMAINE}`, role, passwordHash: "x", ...champs } }).then((u) => u.id);
const rdv = async () => versRdv(await db.rendezVous.findUniqueOrThrow({ where: { id: rdvId } }));
/** Les envois de ce test ; la base peut contenir d'autres directions. */
const pour = (n: string) => envois.filter((e) => e.to === jeton(n));

before(async () => {
  faux = createServer((q, r) => {
    let corps = "";
    q.on("data", (d) => (corps += d));
    q.on("end", () => {
      if (panne) {
        r.statusCode = 500;
        return r.end("panne");
      }
      const lu = JSON.parse(corps);
      r.setHeader("content-type", "application/json");
      if (q.url?.endsWith("getReceipts")) return r.end(JSON.stringify({ data: recus }));
      envois.push(...lu);
      r.end(JSON.stringify({ data: lu.map((e: Envoi) => (e.to.includes("parti") ? { status: "error", details: { error: "DeviceNotRegistered" } } : { status: "ok", id: `recu-${e.to}` })) }));
    });
  });
  await new Promise<void>((ok) => faux.listen(0, "127.0.0.1", ok));
  process.env.EXPO_PUSH_HOST = `http://127.0.0.1:${(faux.address() as { port: number }).port}`;
  await nettoyer();
  await db.pack.create({ data: { id: PACK, nom: "Complet ", dureeMinMinutes: 60, dureeMaxMinutes: 90 } });
  const creerOperateur = (prenom: string) => db.operateur.create({ data: { prenom, nom: "NotificationsTest", telephone: "0600000002" } });
  operateurId = (await creerOperateur("Karim")).id;
  autreOperateurId = (await creerOperateur("Sofia")).id;
  operateur = await compte("karim", "OPERATEUR", { operateurId });
  autreOperateur = await compte("sofia", "OPERATEUR", { operateurId: autreOperateurId });
  directeur = await compte("direction", "OWNER");
  client = await compte("ada", "CLIENT", { prenom: "Ada", nom: "NotificationsTest", telephone: "0600000001" });
  await inscrireAppareil(client, jeton("ada"), "ios");
  await inscrireAppareil(operateur, jeton("karim"), "ios");
  await inscrireAppareil(autreOperateur, jeton("sofia"), "android");
  await inscrireAppareil(directeur, jeton("direction"), "ios");
  const fiche = await db.client.create({
    data: {
      prenom: "Ada", nom: "NotificationsTest", telephone: "0600000001", email: `Ada${DOMAINE}`,
      adresses: { create: { adresse: "1 rue Secrète", ville: "Bordeaux", latitude: 44.84, longitude: -0.58 } },
      vehicules: { create: { categorie: "SUV" } },
    },
    include: { adresses: true, vehicules: true },
  });
  rdvId = (
    await db.rendezVous.create({
      data: {
        clientId: fiche.id, adresseId: fiche.adresses[0].id, vehiculeId: fiche.vehicules[0].id, packId: PACK, operateurId,
        categorieVehicule: "SUV", dateHeure: new Date("2030-01-07T08:30:00Z"), dureeMinutes: 60, prixTotal: 100, acompte: 10, source: "SITE_CLIENT",
        statut: "EN_ATTENTE", acompteStatut: "EN_ATTENTE_PAIEMENT", suiviToken: `jeton-${Math.random()}`, photosAvant: [], photosApres: [], historique: [],
      },
    })
  ).id;
});
beforeEach(() => {
  envois = [];
});
after(async () => {
  faux.closeAllConnections();
  faux.close();
  await nettoyer();
  await db.$disconnect();
});

test("acompte payé : le client, l'opérateur et la direction, une seule fois chacun", async () => {
  await enregistrerPaiement(rdvId, "cs_1");
  await enregistrerPaiement(rdvId, "cs_1");
  assert.deepEqual(pour("ada").map((e) => e.title), ["C'est réservé"]);
  assert.deepEqual(pour("karim").map((e) => e.title), ["Nouveau rendez-vous"]);
  assert.deepEqual(pour("direction").map((e) => e.title), ["Nouvelle réservation"]);
  assert.equal(pour("sofia").length, 0);
  assert.equal(pour("ada")[0].data.lien, `/client/lavage/${rdvId}`);
  assert.equal(pour("ada")[0].body?.startsWith("Complet, "), true);
});

test("rien de sensible sur un écran verrouillé", async () => {
  const r = await rdv();
  await prevenirOperateurRdv(r, "ATTRIBUE");
  await prevenirClientRdv(r, "RAPPEL");
  await annoncerReservation(r);
  for (const e of envois) {
    const texte = `${e.title} ${e.body}`;
    assert.equal(/Secrète|06 ?00|0600/.test(texte), false, texte);
  }
  assert.equal(/€/.test(pour("karim").map((e) => e.body).join()), false, "aucun montant pour l'opérateur");
});

test("un directeur qui prend lui-même la prestation n'est prévenu qu'une fois", async () => {
  await db.utilisateur.update({ where: { id: operateur }, data: { role: "OWNER" } });
  await annoncerReservation(await rdv());
  assert.equal(pour("karim").length, 1);
  await db.utilisateur.update({ where: { id: operateur }, data: { role: "OPERATEUR" } });
});

test("celui qui agit n'est pas prévenu de son propre geste ; l'ancien opérateur l'est", async () => {
  const r = await rdv();
  await prevenirOperateurRdv(r, "DEPLACE", { sauf: operateur });
  assert.equal(pour("karim").length, 0);
  await prevenirOperateurRdv(r, "RETIRE", { operateurId: autreOperateurId });
  assert.deepEqual(pour("sofia").map((e) => e.data.lien), ["/operateur"]);
});

test("l'approche sonne une seule fois, et seulement près de l'adresse", async () => {
  const r = await rdv();
  await signalerApproche(r, 44.9, -0.58);
  assert.equal(envois.length, 0);
  await signalerApproche(r, 44.842, -0.58);
  await signalerApproche(r, 44.841, -0.58);
  assert.deepEqual(pour("ada").map((e) => e.title), ["Karim arrive dans un instant"]);
});

test("le mot de l'opérateur porte son prénom, et le badge compte les non-lues", async () => {
  await marquerLues(client);
  await transmettreMessage(await rdv(), "J'ai fini l'intérieur.");
  await prevenirClientRdv(await rdv(), "SOLDE", 90);
  const [mot, solde] = pour("ada");
  assert.equal(mot.title, "Karim");
  assert.equal(mot.body, "J'ai fini l'intérieur.");
  assert.deepEqual([mot.badge, solde.badge], [1, 2]);
  assert.match(solde.body ?? "", /90,00/);
});

test("la tournée du lendemain : un message par opérateur", async () => {
  await annoncerTournees(new Date("2030-01-07T00:00:00Z"), new Date("2030-01-08T00:00:00Z"));
  assert.deepEqual(pour("karim").map((e) => e.title), ["Un rendez-vous demain"]);
});

test("un téléphone suit le dernier compte connecté, et se tait après la déconnexion", async () => {
  await inscrireAppareil(autreOperateur, jeton("ada"), "ios");
  await prevenirClientRdv(await rdv(), "EN_ROUTE");
  assert.equal(pour("ada").length, 0);
  await inscrireAppareil(client, jeton("ada"), "ios");
  await retirerAppareil(jeton("ada"));
  await prevenirClientRdv(await rdv(), "EN_ROUTE");
  assert.equal(envois.length, 0);
  await inscrireAppareil(client, jeton("ada"), "ios");
  await db.utilisateur.update({ where: { id: client }, data: { actif: false } });
  await pousser([client], { titre: "Compte fermé" });
  assert.equal(envois.length, 0);
  await db.utilisateur.update({ where: { id: client }, data: { actif: true } });
});

test("une application désinstallée est oubliée, au ticket comme au reçu", async () => {
  await inscrireAppareil(client, jeton("parti"), "ios");
  await pousser([client], { titre: "Bonjour" });
  assert.equal(await db.appareilMobile.count({ where: { jeton: jeton("parti") } }), 0);
  recus = { [`recu-${jeton("ada")}`]: { status: "error", details: { error: "DeviceNotRegistered" } } };
  assert.equal(await oublierAppareilsPerdus(), 1);
  assert.equal(await db.appareilMobile.count({ where: { jeton: jeton("ada") } }), 0);
});

test("Expo en panne : rien ne casse, et la notification reste dans l'application", async () => {
  await inscrireAppareil(client, jeton("ada"), "ios");
  const avant = await db.notificationPro.count({ where: { utilisateurId: client } });
  panne = true;
  const erreur = console.error;
  console.error = () => {};
  await prevenirClientRdv(await rdv(), "PRET");
  console.error = erreur;
  panne = false;
  assert.equal(await db.notificationPro.count({ where: { utilisateurId: client } }), avant + 1);
});

test("le jeton est vérifié, et le filtre laisse passer tous les rôles", async () => {
  assert.equal(JETON_VALIDE.test(jeton("ada")), true);
  for (const faux of ["", "ExponentPushToken[]", "https://ailleurs", `${jeton("ada")}x`]) assert.equal(JETON_VALIDE.test(faux), false, faux);
  for (const id of [client, operateur, directeur]) {
    const porteur = await jetonMobile(await db.utilisateur.findUniqueOrThrow({ where: { id } }) as Parameters<typeof jetonMobile>[0]);
    const r = await proxy(new NextRequest("http://localhost/api/auth/notifications", { headers: { authorization: `Bearer ${porteur}` } }));
    assert.equal(r.headers.get("x-middleware-next"), "1");
  }
});
