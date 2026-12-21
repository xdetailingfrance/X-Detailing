/*
 * Le parcours d'un rendez-vous pris par la direction : il apparaît dans le
 * compte du client, et le départ du laveur lui envoie le lien de suivi, même
 * sans compte et sans e-mail. Brevo est remplacé par une façade.
 *
 * DATABASE_URL doit désigner une base dont le nom contient « test ».
 */
import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { creerClient } from "@/lib/clients";
import { db, versRdv } from "@/lib/db";
import { annoncerDepart } from "@/lib/departClient";
import { accueilClient, suiviClient, type CompteClient } from "@/lib/espaceClient";
import { creerRendezVous } from "@/lib/rendezVous";
import { appliquerActionWorkflow } from "@/lib/workflow";

if (!/test/.test(process.env.DATABASE_URL ?? "")) {
  throw new Error("Les tests exigent une base de test : DATABASE_URL doit contenir « test ».");
}
for (const cle of ["TWILIO_ACCOUNT_SID", "EXPO_ACCESS_TOKEN"]) delete process.env[cle];
Object.assign(process.env, { BREVO_API_KEY: "cle-de-test", BREVO_SMS_SENDER: "XDetailing", BREVO_EMAIL_SENDER: "envoi@depart.test" });

const NOM = "DepartTest";
const PACK = "pack-depart-test";
const DOMAINE = "@depart.test";
let operateurId = "";
let envois: { canal: "sms" | "email"; corps: Record<string, unknown> }[] = [];
let smsEnPanne = false;
const vraiFetch = globalThis.fetch;

async function nettoyer() {
  await db.rendezVous.deleteMany({ where: { packId: PACK } });
  await db.utilisateur.deleteMany({ where: { email: { endsWith: DOMAINE } } });
  await db.client.deleteMany({ where: { nom: NOM } });
  await db.operateur.deleteMany({ where: { nom: NOM } });
  await db.pack.deleteMany({ where: { id: PACK } });
}

before(async () => {
  globalThis.fetch = (async (url: string, init?: RequestInit) => {
    if (!String(url).includes("api.brevo.com")) throw new Error(`appel réseau inattendu : ${url}`);
    const canal = String(url).includes("SMS") ? "sms" : "email";
    if (canal === "sms" && smsEnPanne) return Response.json({ message: "crédits épuisés" }, { status: 402 });
    envois.push({ canal, corps: JSON.parse(String(init?.body)) });
    return Response.json({ messageId: "1" }, { status: 201 });
  }) as typeof fetch;
  await nettoyer();
  await db.pack.create({ data: { id: PACK, nom: "Essentiel", dureeMinMinutes: 120, dureeMaxMinutes: 120, tarifs: { create: { categorie: "CITADINE", prix: 80 } } } });
  operateurId = (await db.operateur.create({ data: { prenom: "Mathieu", nom: NOM, telephone: "0600000002" } })).id;
});
beforeEach(() => {
  envois = [];
  smsEnPanne = false;
});
after(async () => {
  globalThis.fetch = vraiFetch;
  await nettoyer();
  await db.$disconnect();
});

async function partirChez(email: string | null) {
  const client = await creerClient({
    prenom: "Inès", nom: NOM, telephone: "06 00 00 00 03", email,
    adresse: { adresse: "1 rue du Test", ville: "Bordeaux", codePostal: "33000", latitude: 44.84, longitude: -0.57 },
    vehicule: { categorie: "CITADINE" },
  });
  const cree = await creerRendezVous({ clientId: client.id, vehiculeId: client.vehicules[0].id, adresseId: client.adresses[0].id, packId: PACK, dateHeure: new Date(Date.now() + 1800000), prixNegocie: 0 });
  assert.ok(cree.ok);
  await db.rendezVous.update({ where: { id: cree.valeur.id }, data: { operateurId, statut: "CONFIRME" } });
  const rdv = versRdv(await db.rendezVous.findUniqueOrThrow({ where: { id: cree.valeur.id } }));
  assert.ok((await appliquerActionWorkflow(rdv, { type: "DEMARRER_ROUTE" })).ok);
  await annoncerDepart(rdv);
  return rdv;
}

test("sans compte : le lien de suivi part par SMS et par e-mail", async () => {
  const rdv = await partirChez(`sans-compte${DOMAINE}`);
  const sms = envois.filter((e) => e.canal === "sms");
  assert.equal(sms.length, 1);
  assert.equal(sms[0].corps.recipient, "33600000003");
  assert.match(String(sms[0].corps.content), new RegExp(`Mathieu est en route.*/suivi/${rdv.suiviToken} `));
  const mails = envois.filter((e) => e.canal === "email");
  assert.equal(mails.length, 1);
  assert.ok(String(mails[0].corps.htmlContent).includes(`/suivi/${rdv.suiviToken}`));
});

test("sans e-mail, le SMS suffit", async () => {
  await partirChez(null);
  assert.deepEqual(envois.map((e) => e.canal), ["sms"]);
});

test("un SMS refusé est consigné, et l'e-mail part quand même", async () => {
  smsEnPanne = true;
  const rdv = await partirChez(`panne${DOMAINE}`);
  assert.deepEqual(envois.map((e) => e.canal), ["email"]);
  assert.equal((await db.sms.findFirstOrThrow({ where: { rendezVousId: rdv.id } })).statut, "ECHEC");
});

test("le compte à la même adresse voit le lavage pris par la direction et son direct", async () => {
  // Saisie telle qu'un téléphone la propose : majuscule et espace final.
  const rdv = await partirChez(`Ines${DOMAINE} `);
  const compte = (await db.utilisateur.create({
    data: { email: `ines${DOMAINE}`, role: "CLIENT", passwordHash: "x", prenom: "Inès", nom: NOM, telephone: "0600000003" },
  })) as CompteClient;
  assert.deepEqual((await accueilClient(compte)).aVenir.map((l) => l.id), [rdv.id]);
  assert.equal((await suiviClient(compte, rdv.id))?.statut, "EN_ROUTE");
  // Même téléphone mais autre adresse : rien, le numéro n'est pas vérifié.
  const autre = (await db.utilisateur.create({
    data: { email: `autre${DOMAINE}`, role: "CLIENT", passwordHash: "x", prenom: "Inès", nom: NOM, telephone: "0600000003" },
  })) as CompteClient;
  assert.equal((await accueilClient(autre)).aVenir.length, 0);
});

test("une faute de frappe dans l'adresse est refusée, avec la bonne proposée", async () => {
  const { lireEmailSaisi } = await import("@/lib/adresseEmail");
  assert.deepEqual(lireEmailSaisi("ines@gmail.om"), { ok: false, erreur: "Adresse e-mail à vérifier : vouliez-vous dire ines@gmail.com ?" });
  for (const faute of ["a@gmial.com", "a@gmail.con", "a@hotmial.fr", "a@icloud.co", "a@orange.fe"]) assert.equal(lireEmailSaisi(faute).ok, false, faute);
  for (const juste of ["Ines@Gmail.com ", "a@free.fr", "a@sfr.fr", "a@live.fr", "a@me.com", "contact@x-detailing.fr", "a@gmx.fr", "a@ac-bordeaux.fr"]) assert.equal(lireEmailSaisi(juste).ok, true, juste);
  assert.deepEqual(lireEmailSaisi(""), { ok: true, email: null });
  assert.deepEqual(lireEmailSaisi(" Ines@Gmail.com "), { ok: true, email: "ines@gmail.com" });
});
