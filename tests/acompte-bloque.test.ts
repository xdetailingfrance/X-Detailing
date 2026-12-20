/*
 * Acompte bloqué à la réservation, débité à l'acceptation, rendu sans réponse.
 * Et le code promo de l'application.
 *
 * DATABASE_URL doit désigner une base dont le nom contient « test ».
 */
import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import { accepterDemande, elargirAlerte, refuserDemande } from "@/lib/alertes";
import { verifierCode } from "@/lib/codePromo";
import { echeanceReponse, rattraperRetards, traiterReveil } from "@/lib/delaiReponse";
import { db } from "@/lib/db";
import { annulerAvantPaiement, type CompteClient } from "@/lib/espaceClient";
import { constaterAcompte } from "@/lib/paiement";
import { appliquerAffectation, changerStatut, suppressionDefinitivePossible, trouverRendezVous } from "@/lib/rendezVous";

if (!/test/.test(process.env.DATABASE_URL ?? "")) throw new Error("Les tests exigent une base de test : DATABASE_URL doit contenir « test ».");
process.env.SESSION_SECRET ??= "secret-de-test-uniquement";
for (const cle of ["BREVO_API_KEY", "TWILIO_ACCOUNT_SID", "EXPO_ACCESS_TOKEN"]) delete process.env[cle];

const NOM = "AcompteTest";
const PACK = "pack-acompte-test";
const MERIGNAC = { latitude: 44.8386, longitude: -0.6436 };
let faux: Server, enPanne = false, patron = "", lucie = "", suspendus: string[] = [];
let compte: CompteClient;
/** État des autorisations chez le Stripe de façade, par session. */
const cartes = new Map<string, { rdvId: string; etat: string }>();
const minuteurs: { rdvId: string; a: number }[] = [];

async function nettoyer() {
  await db.rendezVous.deleteMany({ where: { packId: PACK } });
  await db.utilisateur.deleteMany({ where: { email: { endsWith: "@acompte.test" } } });
  await db.client.deleteMany({ where: { nom: NOM } });
  await db.operateur.deleteMany({ where: { nom: NOM } });
  await db.secteur.deleteMany({ where: { nom: { startsWith: NOM } } });
  await db.pack.deleteMany({ where: { id: PACK } });
  await db.codePromo.deleteMany({ where: { code: { startsWith: "TEST" } } });
}

before(async () => {
  faux = createServer((q, r) => {
    let corps = "";
    q.on("data", (d) => (corps += d));
    q.on("end", () => {
      const dire = (o: object, statut = 200) => {
        r.writeHead(statut, { "content-type": "application/json" });
        r.end(JSON.stringify(o));
      };
      const [, id, action] = /payment_intents\/pi_(\w+?)\/(capture|cancel)/.exec(q.url ?? "") ?? [];
      if (id) {
        if (enPanne) return dire({ error: { message: "panne", type: "invalid_request_error" } }, 400);
        const carte = cartes.get(`cs_${id}`)!;
        if (carte.etat !== "requires_capture") return dire({ error: { message: "état", type: "invalid_request_error" } }, 400);
        carte.etat = action === "capture" ? "succeeded" : "canceled";
        return dire({ id: `pi_${id}`, object: "payment_intent", status: carte.etat });
      }
      if (q.method === "POST") {
        const p = new URLSearchParams(corps);
        if (p.get("metadata[type]") === "minuteur") minuteurs.push({ rdvId: p.get("metadata[rdvId]")!, a: Number(p.get("expires_at")) * 1000 });
        return dire({ id: "cs_minuteur", object: "checkout.session" });
      }
      const session = /sessions\/(\w+)/.exec(q.url ?? "")?.[1] ?? "";
      const carte = cartes.get(session)!;
      dire({
        id: session, object: "checkout.session", status: "complete", metadata: { rdvId: carte.rdvId },
        payment_status: carte.etat === "succeeded" ? "paid" : "unpaid",
        payment_intent: { id: session.replace("cs_", "pi_"), object: "payment_intent", status: carte.etat },
      });
    });
  });
  await new Promise<void>((ok) => faux.listen(0, "127.0.0.1", ok));
  process.env.STRIPE_SECRET_KEY = "sk_test_facade";
  process.env.STRIPE_API_HOST = `http://127.0.0.1:${(faux.address() as { port: number }).port}`;
  await nettoyer();
  suspendus = (await db.operateur.findMany({ where: { statut: "ACTIF" }, select: { id: true } })).map((o) => o.id);
  await db.operateur.updateMany({ where: { id: { in: suspendus } }, data: { statut: "SUSPENDU" } });
  await db.pack.create({ data: { id: PACK, nom: "Complet", dureeMinMinutes: 120, dureeMaxMinutes: 120 } });
  const secteur = (await db.secteur.create({ data: { nom: `${NOM} Bordeaux`, ville: "Bordeaux", latitude: 44.8378, longitude: -0.5792, rayonKm: 30 } })).id;
  const laveur = async (prenom: string, role: "OWNER" | "OPERATEUR") => {
    const { id } = await db.operateur.create({ data: { prenom, nom: NOM, telephone: "0600000000", secteurId: secteur } });
    await db.utilisateur.create({ data: { email: `${prenom.toLowerCase()}@acompte.test`, role, passwordHash: "x", operateurId: id } });
    return id;
  };
  patron = await laveur("Mathieu", "OWNER");
  lucie = await laveur("Lucie", "OPERATEUR");
  const u = await db.utilisateur.create({ data: { email: "zoe@acompte.test", role: "CLIENT", passwordHash: "x", prenom: "Zoé", nom: NOM, telephone: "06 11 22 33 88" } });
  compte = u as unknown as CompteClient;
});
beforeEach(() => void (enPanne = false));
after(async () => {
  faux.closeAllConnections();
  faux.close();
  await nettoyer();
  await db.operateur.updateMany({ where: { id: { in: suspendus } }, data: { statut: "ACTIF" } });
  await db.$disconnect();
});

let n = 0;
async function page(champs = {}) {
  const c = await db.client.create({
    data: { prenom: "Zoé", nom: NOM, telephone: "0600000002", adresses: { create: { adresse: "9 rue X", ville: "Mérignac", codePostal: "33700", ...MERIGNAC } }, vehicules: { create: { categorie: "SUV" } } },
    include: { adresses: true, vehicules: true },
  });
  const session = `cs_${process.pid}x${++n}`;
  const { id } = await db.rendezVous.create({
    data: {
      clientId: c.id, adresseId: c.adresses[0].id, vehiculeId: c.vehicules[0].id, packId: PACK, categorieVehicule: "SUV", source: "SITE_CLIENT", statut: "EN_ATTENTE",
      dateHeure: new Date(Date.now() + (72 + 5 * n) * 3600000), dureeMinutes: 120, prixTotal: 100, acompte: 10, acompteStatut: "EN_ATTENTE_PAIEMENT", stripeSessionId: session,
      suiviToken: `acompte-${Math.random()}`, photosAvant: [], photosApres: [], historique: [], reserveParId: compte.id, ...champs,
    },
  });
  cartes.set(session, { rdvId: id, etat: "requires_capture" });
  return { id, session };
}
/** Une demande dont l'acompte vient d'être bloqué. */
async function demande(champs = {}) {
  const p = await page(champs);
  assert.equal((await constaterAcompte(p.session)).etat, "BLOQUE");
  return p;
}
const lire = async (id: string) => (await trouverRendezVous(id))!;
const echoir = (id: string) => db.rendezVous.update({ where: { id }, data: { reponseAvant: new Date(Date.now() - 1000) } });
const etat = async (p: { id: string; session: string }) => {
  const r = await lire(p.id);
  return [r.statut, r.acompteStatut, cartes.get(p.session)!.etat];
};

test("échéance : deux heures le jour, 10 h après une nuit, jamais après le lavage", () => {
  const loin = new Date("2027-02-01T08:00:00Z");
  const a = (m: string, lavage = loin, delai = 120) => echeanceReponse(new Date(m), lavage, delai).toISOString();
  assert.equal(a("2027-01-05T13:00:00Z"), "2027-01-05T15:00:00.000Z");
  assert.equal(a("2027-01-05T13:00:00Z", loin, 45), "2027-01-05T13:45:00.000Z");
  // 21 h puis 2 h à Paris : le matin même, 10 h. 7 h 59 aussi.
  assert.equal(a("2027-01-05T20:00:00Z"), "2027-01-06T09:00:00.000Z");
  assert.equal(a("2027-01-06T01:00:00Z"), "2027-01-06T09:00:00.000Z");
  assert.equal(a("2027-01-06T06:59:00Z"), "2027-01-06T09:00:00.000Z");
  assert.equal(a("2027-01-06T07:00:00Z"), "2027-01-06T09:00:00.000Z");
  // Lavage à 8 h 30 le lendemain : la réponse tombe avant.
  assert.equal(a("2027-01-05T20:00:00Z", new Date("2027-01-06T07:30:00Z")), "2027-01-06T07:15:00.000Z");
});

test("carte validée : l'acompte est bloqué, personne n'est engagé, deux appels n'en font qu'un", async () => {
  const p = await demande();
  await constaterAcompte(p.session);
  const r = await lire(p.id);
  assert.deepEqual(await etat(p), ["EN_ATTENTE", "AUTORISE", "requires_capture"]);
  assert.ok(!r.operateurId);
  assert.equal(suppressionDefinitivePossible(r), false);
  assert.equal(await db.notificationPro.count({ where: { utilisateurId: compte.id, titre: "Votre demande est envoyée" } }), 1);
  const a = minuteurs.filter((m) => m.rdvId === p.id).map((m) => m.a);
  assert.ok(a.length >= 1 && a.length <= 2);
  assert.ok(a.every((t) => t >= Date.now() + 30 * 60000), "Stripe refuse moins de trente minutes");
  assert.ok(Math.max(...a) > r.reponseAvant!.getTime());
});

test("acceptée : l'acompte est débité et le rendez-vous confirmé", async () => {
  const p = await demande();
  assert.deepEqual(await accepterDemande(p.id, patron, "client"), { ok: true });
  assert.deepEqual(await etat(p), ["CONFIRME", "PAYE", "succeeded"]);
  // Le minuteur sonne quand même : plus rien à annuler.
  await echoir(p.id);
  await traiterReveil(p.id);
  assert.deepEqual(await etat(p), ["CONFIRME", "PAYE", "succeeded"]);
  assert.equal(await annulerAvantPaiement(compte, p.id), "impossible");
});

test("affectée par la direction : cela vaut acceptation", async () => {
  const p = await demande();
  await appliquerAffectation(await lire(p.id), lucie);
  assert.deepEqual(await etat(p), ["CONFIRME", "PAYE", "succeeded"]);
});

test("sans réponse : annulée, rien n'est débité, le client et la direction le savent", async () => {
  const p = await demande();
  await traiterReveil(p.id);
  assert.deepEqual(await etat(p), ["EN_ATTENTE", "AUTORISE", "requires_capture"], "pas avant l'heure");
  await echoir(p.id);
  await Promise.all([traiterReveil(p.id), rattraperRetards(), traiterReveil(p.id)]);
  assert.deepEqual(await etat(p), ["ANNULE", "LIBERE", "canceled"]);
  assert.equal(await db.notificationPro.count({ where: { utilisateurId: compte.id, titre: "Personne n'était disponible" } }), 1);
  assert.equal(await db.notificationPro.count({ where: { type: "DEMANDE_EXPIREE", lien: { endsWith: p.id }, utilisateur: { email: "mathieu@acompte.test" } } }), 1);
  assert.equal((await accepterDemande(p.id, patron, "client")).ok, false);
});

test("acceptée à la seconde où elle expire : jamais débitée et annulée à la fois", async () => {
  for (let i = 0; i < 6; i++) {
    const p = await demande();
    await echoir(p.id);
    await Promise.all(i % 2 ? [accepterDemande(p.id, patron, "client"), traiterReveil(p.id)] : [traiterReveil(p.id), accepterDemande(p.id, patron, "client")]);
    const e = (await etat(p)).join();
    assert.ok(["CONFIRME,PAYE,succeeded", "ANNULE,LIBERE,canceled"].includes(e), e);
  }
});

test("le client renonce, ou la direction annule : le blocage est levé", async () => {
  const a = await demande();
  assert.equal(await annulerAvantPaiement(compte, a.id), "ok");
  assert.deepEqual(await etat(a), ["ANNULE", "LIBERE", "canceled"]);
  const b = await demande();
  await changerStatut(await lire(b.id), "ANNULE");
  assert.deepEqual(await etat(b), ["ANNULE", "LIBERE", "canceled"]);
});

test("Stripe en panne à l'acceptation : le laveur garde le lavage, le débit est repris ensuite", async () => {
  const p = await demande();
  enPanne = true;
  assert.equal((await accepterDemande(p.id, patron, "client")).ok, true);
  assert.deepEqual(await etat(p), ["CONFIRME", "AUTORISE", "requires_capture"]);
  enPanne = false;
  await db.$executeRaw`UPDATE "RendezVous" SET "updatedAt" = now() - interval '5 minutes' WHERE id = ${p.id}`;
  await rattraperRetards();
  assert.deepEqual(await etat(p), ["CONFIRME", "PAYE", "succeeded"]);
});

test("carte validée après l'abandon du créneau : rien n'est débité", async () => {
  const p = await page({ statut: "ANNULE" });
  await constaterAcompte(p.session);
  assert.deepEqual(await etat(p), ["ANNULE", "LIBERE", "canceled"]);
});

test("rappel avant l'échéance : une fois, à ceux qui n'ont pas dit non", async () => {
  const p = await demande();
  await elargirAlerte(p.id);
  await refuserDemande(p.id, lucie);
  await db.rendezVous.update({ where: { id: p.id }, data: { reponseAvant: new Date(Date.now() + 59 * 60000) } });
  await traiterReveil(p.id);
  await traiterReveil(p.id);
  const rappels = await db.notificationPro.findMany({ where: { lien: `/operateur/demandes/${p.id}`, titre: { startsWith: "Toujours" } }, select: { utilisateur: { select: { email: true } } } });
  assert.deepEqual(rappels.map((r) => r.utilisateur.email), ["mathieu@acompte.test"]);
});

test("personne à prévenir : la demande attend la direction, sans attribution d'office", async () => {
  await db.operateur.updateMany({ where: { nom: NOM }, data: { statut: "SUSPENDU" } });
  const p = await demande();
  await db.operateur.updateMany({ where: { nom: NOM }, data: { statut: "ACTIF" } });
  assert.deepEqual(await etat(p), ["EN_ATTENTE", "AUTORISE", "requires_capture"]);
});

test("code promo : première réservation seulement, jusqu'à sa date, et tant qu'il est actif", async () => {
  await db.rendezVous.deleteMany({ where: { packId: PACK } });
  const neuf = await verifierCode(" xapp15 ", compte);
  assert.deepEqual(neuf, Date.now() < Date.parse("2027-01-15T23:00:00Z") ? { ok: true, code: "XAPP15", pourcent: 15 } : { ok: false, erreur: "Ce code n'est plus valable." });
  await db.codePromo.createMany({ data: [{ code: "TESTOK", pourcent: 15 }, { code: "TESTFINI", pourcent: 15, fin: new Date(Date.now() - 1) }, { code: "TESTARRET", pourcent: 15, actif: false }] });
  const ok = async (code: string) => (await verifierCode(code, compte)).ok;
  assert.deepEqual([await ok("testok"), await ok("TESTFINI"), await ok("TESTARRET"), await ok("RIEN"), await ok("")], [true, false, false, false, false]);

  const p = await page();
  assert.equal(await ok("TESTOK"), true, "une page de paiement abandonnée ne compte pas");
  await db.rendezVous.update({ where: { id: p.id }, data: { codePromo: "TESTOK" } });
  assert.equal(await ok("TESTOK"), false, "mais le même code n'ouvre pas deux pages");
  await db.rendezVous.update({ where: { id: p.id }, data: { statut: "ANNULE" } });
  assert.equal(await ok("TESTOK"), true);

  // Déjà client au téléphone, sans compte : même numéro, écrit autrement.
  const q = await page({ reserveParId: null, acompteStatut: null });
  assert.equal(await ok("TESTOK"), true);
  await db.client.update({ where: { id: (await db.rendezVous.findUniqueOrThrow({ where: { id: q.id } })).clientId }, data: { telephone: "+33611223388" } });
  assert.equal(await ok("TESTOK"), false);
});
