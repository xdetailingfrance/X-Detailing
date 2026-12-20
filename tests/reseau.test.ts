/*
 * Le réseau de licenciés, de la candidature à la facture mensuelle, et la
 * preuve que le secteur de X Detailing n'en est pas changé.
 *
 * DATABASE_URL doit désigner une base dont le nom contient « test ».
 */
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import { accepterDemande, lireDemande, refuserDemande } from "@/lib/alertes";
import { deplacementPourAdresse } from "@/lib/bareme";
import { lienInscription, relireCompte } from "@/lib/connect";
import { db } from "@/lib/db";
import { creneauxDisponibles } from "@/lib/disponibilites";
import { factureReseauPdf } from "@/lib/factureReseauPdf";
import { decalerJour, jourParis } from "@/lib/heure";
import { indicateurs } from "@/lib/indicateurs";
import { candidater, changerStatutLicencie, creerAcces, enregistrerCommunes, envoyerAcces, validerLicencie } from "@/lib/licencies";
import { constaterAcompte, creerSessionPaiementSolde, verifierSolde } from "@/lib/paiement";
import { stripe } from "@/lib/stripe";
import { POST as webhookLicencies } from "@/app/api/stripe/webhook/licencies/route";
import { chiffresReseau, facturerLicencies } from "@/lib/partsReseau";
import { trouverRendezVous } from "@/lib/rendezVous";
import { reserverEnLigne } from "@/lib/reservationEnLigne";
import { appliquerActionWorkflow } from "@/lib/workflow";

if (!/test/.test(process.env.DATABASE_URL ?? "")) throw new Error("Les tests exigent une base de test : DATABASE_URL doit contenir « test ».");
process.env.SESSION_SECRET ??= "secret-de-test-uniquement";
for (const cle of ["BREVO_API_KEY", "TWILIO_ACCOUNT_SID", "EXPO_ACCESS_TOKEN"]) delete process.env[cle];

const NOM = "ReseauTest", PACK = "pack-reseau-test", SIRET = "73282932000074";
const LIEUX: Record<string, [number, number, string]> = { toulouse: [43.6045, 1.444, "31555"], colomiers: [43.6112, 1.3367, "31149"], merignac: [44.8386, -0.6436, "33281"] };
const vraiFetch = globalThis.fetch;
let faux: Server, km = 25, compteActif = false, n = 0, suspendus: string[] = [];
const sessions = new Map<string, { rdvId: string; etat: string; demande: URLSearchParams; compte: string | null }>();
let licencieId = "", secteurId = "", laveurId = "", patronId = "";
let commissionAvant = true;

const lieuDe = (q: string) => Object.entries(LIEUX).find(([nom]) => q.toLowerCase().includes(nom))?.[1];

async function nettoyer() {
  await db.rendezVous.deleteMany({ where: { packId: PACK } });
  await db.factureReseau.deleteMany({ where: { licencie: { siret: SIRET } } });
  await db.utilisateur.deleteMany({ where: { email: { endsWith: "@reseau.test" } } });
  await db.client.deleteMany({ where: { nom: NOM } });
  await db.secteur.updateMany({ where: { nom: { startsWith: NOM } }, data: { licencieId: null } });
  await db.licencie.deleteMany({ where: { siret: SIRET } });
  await db.operateur.deleteMany({ where: { nom: NOM } });
  await db.secteur.deleteMany({ where: { nom: { startsWith: NOM } } });
  await db.pack.deleteMany({ where: { id: PACK } });
}

before(async () => {
  faux = createServer((q, r) => {
    let corps = "";
    q.on("data", (d) => (corps += d));
    q.on("end", () => {
      const dire = (o: object) => {
        r.writeHead(200, { "content-type": "application/json" });
        r.end(JSON.stringify(o));
      };
      const url = q.url ?? "", p = new URLSearchParams(corps), compte = (q.headers["stripe-account"] as string | undefined) ?? null;
      // Comme chez Stripe : un paiement n'existe que sur le compte qui l'a créé.
      const inconnu = () => {
        r.writeHead(404, { "content-type": "application/json" });
        r.end(JSON.stringify({ error: { type: "invalid_request_error", message: "No such object" } }));
      };
      if (url === "/v1/accounts") return dire({ id: "acct_test", object: "account" });
      if (url.startsWith("/v1/accounts/")) return dire({ id: "acct_test", object: "account", charges_enabled: compteActif, payouts_enabled: compteActif });
      if (url === "/v1/account_links") return dire({ object: "account_link", url: "https://connect.stripe.test/x" });
      const capture = /payment_intents\/pi_(\w+)\/(capture|cancel)/.exec(url);
      if (capture) {
        if (sessions.get(`cs_${capture[1]}`)?.compte !== compte) return inconnu();
        sessions.get(`cs_${capture[1]}`)!.etat = capture[2] === "capture" ? "succeeded" : "canceled";
        return dire({ id: `pi_${capture[1]}`, object: "payment_intent", status: sessions.get(`cs_${capture[1]}`)!.etat });
      }
      if (q.method === "POST") {
        if (p.get("metadata[type]") === "minuteur") return compte ? inconnu() : dire({ id: "cs_minuteur", object: "checkout.session" });
        const id = `cs_r${++n}`;
        sessions.set(id, { rdvId: p.get("metadata[rdvId]")!, etat: "requires_capture", demande: p, compte });
        return dire({ id, object: "checkout.session", url: "https://checkout.stripe.test/" + id });
      }
      const id = /sessions\/(\w+)/.exec(url)![1], s = sessions.get(id);
      if (!s || s.compte !== compte) return inconnu();
      dire({
        id, object: "checkout.session", status: "complete", metadata: { rdvId: s.rdvId, ...(s.demande.get("metadata[type]") && { type: s.demande.get("metadata[type]") }) }, payment_status: s.etat === "succeeded" ? "paid" : "unpaid",
        payment_intent: { id: id.replace("cs_", "pi_"), object: "payment_intent", status: s.etat, application_fee_amount: Number(s.demande.get("payment_intent_data[application_fee_amount]")) || null },
      });
    });
  });
  await new Promise<void>((ok) => faux.listen(0, "127.0.0.1", ok));
  process.env.STRIPE_SECRET_KEY = "sk_test_facade";
  process.env.STRIPE_CONNECT = "1";
  process.env.STRIPE_WEBHOOK_SECRET_CONNECT = "whsec_reseau";
  process.env.STRIPE_API_HOST = `http://127.0.0.1:${(faux.address() as { port: number }).port}`;
  // Aucun service public n'est appelé pendant les tests.
  globalThis.fetch = async (entree, options) => {
    const url = new URL(entree instanceof Request ? entree.url : String(entree));
    const json = (o: unknown) => new Response(JSON.stringify(o), { headers: { "content-type": "application/json" } });
    if (url.hostname === "api-adresse.data.gouv.fr") {
      const l = lieuDe(url.searchParams.get("q") ?? "");
      return json({ features: l ? [{ geometry: { coordinates: [l[1], l[0]] } }] : [] });
    }
    if (url.hostname === "data.geopf.fr") return json({ distance: km, duration: km });
    if (url.hostname === "geo.api.gouv.fr") {
      const toutes = Object.entries(LIEUX).map(([nom, [lat, lon, code]]) => ({ code, nom, codesPostaux: [code.slice(0, 2) + "000"], centre: { coordinates: [lon, lat] } }));
      const dep = /departements\/(\w+)/.exec(url.pathname)?.[1];
      return json(dep ? toutes.filter((c) => c.code.startsWith(dep)) : toutes.filter((c) => Math.abs(c.centre.coordinates[1] - Number(url.searchParams.get("lat"))) < 0.001));
    }
    return vraiFetch(entree, options);
  };
  await nettoyer();
  suspendus = (await db.operateur.findMany({ where: { statut: "ACTIF" }, select: { id: true } })).map((o) => o.id);
  await db.operateur.updateMany({ where: { id: { in: suspendus } }, data: { statut: "SUSPENDU" } });
  commissionAvant = (await db.reglages.findUnique({ where: { verrou: 1 } }))?.commissionActive ?? true;
  // Coupée exprès : la part d'un licencié n'en dépend pas.
  await db.reglages.updateMany({ data: { commissionActive: false } });
  await db.pack.create({ data: { id: PACK, nom: "Complet", dureeMinMinutes: 120, dureeMaxMinutes: 120, tarifs: { create: { categorie: "SUV", prix: 100 } } } });
  const maison = await db.secteur.create({ data: { nom: `${NOM} Bordeaux`, ville: "Bordeaux", latitude: 44.8378, longitude: -0.5792, rayonKm: 30 } });
  const patron = await db.operateur.create({ data: { prenom: "Mathieu", nom: NOM, telephone: "0600000000", secteurId: maison.id } });
  patronId = patron.id;
  await db.utilisateur.create({ data: { email: "mathieu@reseau.test", role: "OWNER", passwordHash: "x", operateurId: patron.id } });
});
after(async () => {
  globalThis.fetch = vraiFetch;
  faux.closeAllConnections();
  faux.close();
  await nettoyer();
  await db.operateur.updateMany({ where: { id: { in: suspendus } }, data: { statut: "ACTIF" } });
  await db.reglages.updateMany({ data: { commissionActive: commissionAvant } });
  await db.$disconnect();
});

const jourLibre = () => {
  // Un jour de semaine, au-delà du délai minimum.
  let j = decalerJour(jourParis(new Date()), 3);
  while ([0, 6].includes(new Date(`${j}T12:00:00Z`).getUTCDay())) j = decalerJour(j, 1);
  return j;
};
const reserver = (ville: string, heure: string, jour = jourLibre()) =>
  reserverEnLigne({ packId: PACK, categorie: "SUV", optionIds: [], jour, heure, prenom: "Zoé", nom: NOM, telephone: `06${String(++n).padStart(8, "1")}`, email: "zoe@exemple.test", adresse: "1 rue X", ville, codePostal: ville === "Merignac" ? "33700" : "31000" }, "https://exemple.test");
const derniere = () => [...sessions].at(-1)!;

const DOSSIER = { prenom: "Inès", nom: NOM, email: "ines@reseau.test", telephone: "0612345678", dateNaissance: "1990-05-04", raisonSociale: "Inès Auto", statutJuridique: "AUTO_ENTREPRENEUR", siret: SIRET, assujettiTva: "non", adresse: "2 rue Y", codePostal: "31000", ville: "Toulouse", villeSouhaitee: "Toulouse" };

test("candidature : contrôlée, jamais réécrite par un inconnu, aucun accès ouvert", async () => {
  for (const [champ, valeur] of [["siret", "12345678901234"], ["dateNaissance", "2015-01-01"], ["email", "x"], ["codePostal", "31"]]) assert.equal((await candidater({ ...DOSSIER, [champ]: valeur })).ok, false, champ);
  assert.equal((await candidater({ ...DOSSIER, assujettiTva: "oui" })).ok, false);
  assert.equal((await candidater(DOSSIER)).ok, true);
  assert.equal((await candidater({ ...DOSSIER, email: "pirate@reseau.test" })).ok, true);
  const l = await db.licencie.findUniqueOrThrow({ where: { siret: SIRET } });
  assert.equal(l.email, "ines@reseau.test");
  assert.equal(await db.utilisateur.count({ where: { email: l.email } }), 0);
  assert.equal(await db.notificationPro.count({ where: { type: "CANDIDATURE_LICENCIE", utilisateur: { email: "mathieu@reseau.test" } } }), 1);
  licencieId = l.id;
});

test("communes : une seule fois, et jamais chez X Detailing", async () => {
  secteurId = (await db.secteur.create({ data: { nom: `${NOM} Toulouse`, reseau: true } })).id;
  const autre = (await db.secteur.create({ data: { nom: `${NOM} Ouest`, reseau: true } })).id;
  assert.equal((await enregistrerCommunes(secteurId, ["31555", "31149"], "systeme")).ok, true);
  assert.equal((await enregistrerCommunes(autre, ["31149"], "systeme")).ok, false);
  const bordelais = await enregistrerCommunes(autre, ["33281"], "systeme");
  assert.match(bordelais.ok ? "" : bordelais.erreur, /servi par X Detailing/);
  assert.equal(await db.secteurCommune.count({ where: { secteurId: autre } }), 0);
});

test("validation : dossier complet exigé, un licencié par secteur, accès à usage unique", async () => {
  assert.equal((await validerLicencie(licencieId, secteurId, 20, "systeme")).ok, false, "sans assurance");
  await db.licencie.update({ where: { id: licencieId }, data: { assuranceChemin: "licences/x.pdf", assuranceExpireLe: new Date(Date.now() + 90 * 86400000) } });
  const v = await validerLicencie(licencieId, secteurId, 20, "systeme");
  assert.ok(v.ok);
  laveurId = (await db.licencie.findUniqueOrThrow({ where: { id: licencieId } })).operateurId!;
  const jeton = v.valeur.lien.split("/").pop()!;
  const neuf = await envoyerAcces(licencieId);
  assert.ok(neuf.ok);
  assert.equal((await creerAcces(jeton, "mot-de-passe-test")).ok, false, "l'ancien lien est périmé");
  const bon = neuf.valeur.lien.split("/").pop()!;
  assert.equal((await creerAcces(bon, "court")).ok, false);
  const deux = await Promise.all([creerAcces(bon, "mot-de-passe-test"), creerAcces(bon, "mot-de-passe-test")]);
  assert.equal(deux.filter((x) => x.ok).length, 1);
  const compte = await db.utilisateur.findUniqueOrThrow({ where: { email: "ines@reseau.test" } });
  assert.deepEqual([compte.role, compte.operateurId], ["OPERATEUR", laveurId]);
});

test("le secteur reste fermé tant que le prix au km et Stripe ne sont pas prêts", async () => {
  const [lat, lon] = LIEUX.colomiers;
  assert.equal((await deplacementPourAdresse(lat, lon)).horsBareme, true);
  await db.secteur.update({ where: { id: secteurId }, data: { prixKm: 0.8 } });
  assert.equal((await reserver("Colomiers", "08:30")).statut, 422);
  assert.match(await lienInscription(licencieId, "https://exemple.test"), /connect\.stripe/);
  assert.equal(await relireCompte(licencieId), false);
  assert.equal((await deplacementPourAdresse(lat, lon)).horsBareme, true);
  compteActif = true;
  assert.equal(await relireCompte(licencieId), true);
  // 25 km par la route, 10 offerts, 0,80 € au-delà.
  const d = await deplacementPourAdresse(lat, lon);
  assert.deepEqual([d.horsBareme, d.frais, d.secteurReseauId], [false, 12, secteurId]);
  km = 8;
  assert.equal((await deplacementPourAdresse(lat, lon)).frais, 0);
  km = 25;
});

test("réservation : le licencié encaisse l'acompte, X Detailing sa seule part, la demande n'arrive qu'à lui", async () => {
  const r = await reserver("Colomiers", "08:30");
  assert.equal(r.statut, 201, JSON.stringify(r.corps));
  const [session, s] = derniere();
  const p = (cle: string) => s.demande.get(`payment_intent_data[${cle}]`);
  // 100 € + 12 € de route : 11,20 € d'acompte, 20 % pour X Detailing.
  assert.deepEqual([s.compte, p("transfer_data][destination"), p("on_behalf_of"), p("application_fee_amount"), p("capture_method")], ["acct_test", null, null, "224", "manual"]);
  assert.equal((await constaterAcompte(session)).etat, "BLOQUE");
  assert.deepEqual(await lireDemande(s.rdvId, patronId), { id: s.rdvId, etat: "CLOSE" }, "hors de l'équipe du secteur, rien à lire");
  assert.ok(await lireDemande(s.rdvId, laveurId));
  const recues = await db.notificationPro.findMany({ where: { type: "DEMANDE_LAVAGE", lien: { endsWith: s.rdvId } }, include: { utilisateur: true } });
  assert.deepEqual(recues.map((x) => x.utilisateur.email), ["ines@reseau.test"]);
  assert.equal((await accepterDemande(s.rdvId, patronId, "systeme")).ok, false);
  assert.equal((await accepterDemande(s.rdvId, laveurId, "systeme")).ok, true);
  const rdv = await db.rendezVous.findUniqueOrThrow({ where: { id: s.rdvId } });
  assert.deepEqual([rdv.statut, rdv.acompteStatut, rdv.licencieId, rdv.partPrelevee.toNumber(), rdv.stripeDestination], ["CONFIRME", "PAYE", licencieId, 2.24, "acct_test"]);
});

test("les agendas sont séparés : ce créneau est pris à Toulouse, libre à Bordeaux", async () => {
  const jour = jourLibre();
  assert.ok(!(await creneauxDisponibles(jour, 120, undefined, { secteurReseauId: secteurId })).includes("08:30"));
  assert.ok((await creneauxDisponibles(jour, 120)).includes("08:30"));
  const r = await reserver("Merignac", "08:30");
  assert.equal(r.statut, 201, JSON.stringify(r.corps));
  const s = derniere()[1];
  assert.deepEqual([s.compte, s.demande.get("payment_intent_data[application_fee_amount]")], [null, null]);
  assert.equal((await db.rendezVous.findUniqueOrThrow({ where: { id: s.rdvId } })).licencieId, null);
});

test("refus du licencié : la direction est prévenue, l'équipe de Bordeaux n'est pas sollicitée", async () => {
  await reserver("Toulouse", "11:30");
  const [session, s] = derniere();
  await constaterAcompte(session);
  await refuserDemande(s.rdvId, laveurId);
  assert.equal(await db.notificationPro.count({ where: { type: "RDV_SANS_PRENEUR", lien: { endsWith: s.rdvId }, utilisateur: { email: "mathieu@reseau.test" } } }), 1);
  assert.equal(await db.notificationPro.count({ where: { type: "DEMANDE_LAVAGE", lien: { endsWith: s.rdvId }, utilisateur: { email: "mathieu@reseau.test" } } }), 0);
});

const avertir = async (compte: string | undefined, type: string, objet: object, secret = "whsec_reseau") => {
  const corps = JSON.stringify({ id: "evt_1", object: "event", type, livemode: true, ...(compte && { account: compte }), data: { object: objet } });
  const signature = await stripe().webhooks.generateTestHeaderStringAsync({ payload: corps, secret });
  return (await webhookLicencies(new Request("https://exemple.test/api/stripe/webhook/licencies", { method: "POST", body: corps, headers: { "stripe-signature": signature } }))).status;
};

test("webhook des licenciés : un compte ne vaut que pour ses propres lavages", async () => {
  assert.equal((await reserver("Toulouse", "15:00")).statut, 201);
  const [session, s] = derniere();
  const etat = async (id: string) => (await db.rendezVous.findUniqueOrThrow({ where: { id } })).acompteStatut;
  const paye = { id: session, object: "checkout.session", payment_status: "unpaid", metadata: { rdvId: s.rdvId } };
  assert.equal(await avertir("acct_test", "checkout.session.completed", paye, "whsec_autre"), 400);
  assert.equal(await avertir("acct_pirate", "checkout.session.completed", paye), 200);
  assert.equal(await avertir("acct_test", "checkout.session.completed", { ...paye, id: "cs_fabriquee" }), 200);
  assert.equal(await avertir("acct_test", "checkout.session.expired", { ...paye, id: "cs_fabriquee" }), 200);
  assert.equal(await etat(s.rdvId), "EN_ATTENTE_PAIEMENT");
  assert.equal(await avertir("acct_test", "checkout.session.completed", paye), 200);
  assert.equal(await etat(s.rdvId), "AUTORISE");

  // Le licencié annonce, depuis son compte, le solde d'un lavage de Bordeaux.
  assert.equal((await reserver("Merignac", "11:30")).statut, 201);
  const bordeaux = derniere()[1].rdvId;
  await db.rendezVous.update({ where: { id: bordeaux }, data: { statut: "PAIEMENT" } });
  await avertir("acct_test", "checkout.session.completed", { id: "cs_x", object: "checkout.session", payment_status: "paid", metadata: { type: "solde", rdvId: bordeaux } });
  assert.equal((await db.rendezVous.findUniqueOrThrow({ where: { id: bordeaux } })).statut, "PAIEMENT");
  await db.rendezVous.deleteMany({ where: { id: { in: [bordeaux, s.rdvId] } } });
});

test("solde par carte : constaté au retour du client, la part est complète", async () => {
  assert.equal((await reserver("Colomiers", "15:00")).statut, 201);
  const [acompte, s] = derniere();
  await constaterAcompte(acompte);
  assert.equal((await accepterDemande(s.rdvId, laveurId, "systeme")).ok, true);
  await db.rendezVous.update({ where: { id: s.rdvId }, data: { statut: "PAIEMENT", signatureFinAt: new Date(), signatureFinDataUrl: "x" } });
  assert.ok((await appliquerActionWorkflow((await trouverRendezVous(s.rdvId))!, { type: "CHOISIR_MODE_PAIEMENT", mode: "CARTE" })).ok);
  assert.ok((await appliquerActionWorkflow((await trouverRendezVous(s.rdvId))!, { type: "ENVOYER_LIEN_PAIEMENT" })).ok);
  await creerSessionPaiementSolde((await trouverRendezVous(s.rdvId))!, "https://exemple.test", null);
  const [solde, page] = derniere();
  page.etat = "succeeded";
  // Référence d'un autre lavage dans l'adresse de retour : rien ne bouge.
  await assert.rejects(verifierSolde(solde));
  await verifierSolde(solde, s.rdvId);
  await verifierSolde(solde, s.rdvId);
  const rdv = await db.rendezVous.findUniqueOrThrow({ where: { id: s.rdvId } });
  assert.deepEqual([rdv.statut, rdv.partPrelevee.toNumber(), rdv.commissionMontant!.toNumber()], ["TERMINE", 22.4, 22.4]);
  await db.rendezVous.delete({ where: { id: s.rdvId } });
});

test("facture au nom du licencié, puis une seule facture mensuelle de X Detailing", async () => {
  const id = [...sessions.values()][0].rdvId;
  // Lavage ramené au mois dernier pour être facturable.
  const maintenant = new Date("2031-03-03T06:00:00Z");
  await db.rendezVous.update({ where: { id }, data: { dateHeure: new Date("2031-02-10T09:00:00Z"), statut: "PAIEMENT", signatureFinAt: new Date(), signatureFinDataUrl: "x" } });
  // Solde par carte : le reste de la part, pas un centime de plus.
  await creerSessionPaiementSolde((await trouverRendezVous(id))!, "https://exemple.test", null);
  const { demande: solde, compte } = derniere()[1];
  assert.deepEqual([solde.get("line_items[0][price_data][unit_amount]"), solde.get("payment_intent_data[application_fee_amount]"), compte], ["10080", "2016", "acct_test"]);
  for (const action of [{ type: "CHOISIR_MODE_PAIEMENT", mode: "ESPECES" }, { type: "CONFIRMER_PAIEMENT" }] as const) {
    const r = await appliquerActionWorkflow((await trouverRendezVous(id))!, action);
    assert.ok(r.ok, `${action.type} ${JSON.stringify(r)}`);
  }
  const rdv = await db.rendezVous.findUniqueOrThrow({ where: { id } });
  // La deuxième de ce licencié : sa suite continue, sans trou.
  assert.match(rdv.numeroFacture!, /^L\d{3,}-\d{4}-0002$/);
  assert.match(JSON.stringify(rdv.emetteur), /Inès ReseauTest EI/);
  assert.deepEqual([rdv.tauxCommission!.toNumber(), rdv.commissionMontant!.toNumber()], [0.2, 22.4]);

  const [une] = await facturerLicencies(maintenant);
  assert.match(une, /^RES-2031-\d{4}$/);
  assert.deepEqual(await facturerLicencies(maintenant), []);
  const f = await db.factureReseau.findUniqueOrThrow({ where: { numero: une } });
  assert.deepEqual([f.mois, f.totalTtc.toNumber(), f.dejaPreleve.toNumber()], ["2031-02", 22.4, 2.24]);
  const pdf = await factureReseauPdf(f.id, licencieId);
  assert.equal(Buffer.from(pdf!.octets.slice(0, 4)).toString(), "%PDF");
  assert.equal(await factureReseauPdf(f.id, "un-autre"), null);
  await db.compteur.deleteMany({ where: { serie: "RESEAU", annee: 2031 } });
});

test("les chiffres ne mélangent pas les lavages X Detailing et les parts du réseau", async () => {
  const c = await chiffresReseau("2031-02");
  const s = c.secteurs.find((x) => x.secteurId === secteurId)!;
  assert.deepEqual([s.lavages, s.ca, s.panierMoyen, s.part, s.etat], [1, 112, 112, 22.4, "EN_SERVICE"]);
  assert.deepEqual([c.maison.ca, c.partsReseau], [0, 22.4]);
  const i = await indicateurs({ periode: "personnalisee", du: "2031-02-01", au: "2031-02-28" } as never);
  assert.equal(i.caRealise, 0);
  assert.deepEqual(i.reseau, { parts: 22.4, caLicencies: 112, lavages: 1 });
  const ce = await chiffresReseau(jourParis(new Date()).slice(0, 7));
  assert.equal(ce.secteurs.find((x) => x.secteurId === secteurId)!.acceptation, 50);
});

test("suspendu : son secteur se ferme, Bordeaux continue", async () => {
  assert.equal((await changerStatutLicencie(licencieId, "SUSPENDU", "systeme")).ok, true);
  assert.equal((await reserver("Colomiers", "15:00")).statut, 422);
  assert.equal((await reserver("Merignac", "15:00")).statut, 201);
  assert.equal((await changerStatutLicencie(licencieId, "ACTIF", "systeme")).ok, true);
  assert.equal((await reserver("Colomiers", "15:00")).statut, 201);
});
