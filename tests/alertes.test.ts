/*
 * Lavages proposés aux laveurs : le patron d'abord, les autres ensuite, un
 * seul gagnant ; et les camions montrés au public.
 *
 * DATABASE_URL doit désigner une base dont le nom contient « test ».
 */
import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { accepterDemande, demandesOuvertes, elargirAlerte, elargirAlertesEchues, lireDemande, publierReservation, refuserDemande } from "@/lib/alertes";
import { attribuerAutomatiquement } from "@/lib/attribution";
import { db, versRdv } from "@/lib/db";
import { camionsDisponibles, estDisponible, seDireDisponible, seRetirer } from "@/lib/laveursDisponibles";

if (!/test/.test(process.env.DATABASE_URL ?? "")) throw new Error("Les tests exigent une base de test : DATABASE_URL doit contenir « test ».");
process.env.SESSION_SECRET ??= "secret-de-test-uniquement";
process.env.DISABLE_AUTH = "false";
for (const cle of ["BREVO_API_KEY", "TWILIO_ACCOUNT_SID", "EXPO_ACCESS_TOKEN"]) delete process.env[cle];

const NOM = "AlertesTest";
const PACK = "pack-alertes-test";
const MERIGNAC = { latitude: 44.8386, longitude: -0.6436 };
let patron = "", lucie = "", karim = "", toulousain = "", secteur = "", loin = "", suspendus: string[] = [];
const comptes: Record<string, string> = {};

async function nettoyer() {
  await db.rendezVous.deleteMany({ where: { packId: PACK } });
  await db.utilisateur.deleteMany({ where: { email: { endsWith: "@alertes.test" } } });
  await db.client.deleteMany({ where: { nom: NOM } });
  await db.operateur.deleteMany({ where: { nom: NOM } });
  await db.secteur.deleteMany({ where: { nom: { startsWith: NOM } } });
  await db.pack.deleteMany({ where: { id: PACK } });
}
async function laveur(prenom: string, role: "OWNER" | "OPERATEUR", secteurId: string) {
  const { id } = await db.operateur.create({ data: { prenom, nom: NOM, telephone: "0600000000", secteurId, latitudeDomicile: 44.8, longitudeDomicile: -0.6 } });
  comptes[id] = (await db.utilisateur.create({ data: { email: `${prenom.toLowerCase()}@alertes.test`, role, passwordHash: "x", operateurId: id } })).id;
  return id;
}
let heures = 0;
async function reservation(champs = {}) {
  const c = await db.client.create({
    data: { prenom: "Zoé", nom: NOM, telephone: "0611223344", adresses: { create: { adresse: "9 rue Secrète", ville: "Mérignac", codePostal: "33700", ...MERIGNAC } }, vehicules: { create: { categorie: "SUV" } } },
    include: { adresses: true, vehicules: true },
  });
  return versRdv(
    await db.rendezVous.create({
      data: {
        clientId: c.id, adresseId: c.adresses[0].id, vehiculeId: c.vehicules[0].id, packId: PACK, categorieVehicule: "SUV", source: "SITE_CLIENT", statut: "CONFIRME",
        dateHeure: new Date(Date.now() + (48 + 5 * heures++) * 3600000), dureeMinutes: 120, prixTotal: 100, acompte: 10, suiviToken: `alerte-${Math.random()}`, photosAvant: [], photosApres: [], historique: [], ...champs,
      },
    })
  );
}
const prevenus = async (rdvId: string) =>
  (await db.notificationPro.findMany({ where: { type: "DEMANDE_LAVAGE", lien: `/operateur/demandes/${rdvId}` } })).map((n) => Object.keys(comptes).find((o) => comptes[o] === n.utilisateurId)).sort();

before(async () => {
  await nettoyer();
  // Les opérateurs laissés par d'autres fichiers fausseraient les comptes.
  suspendus = (await db.operateur.findMany({ where: { statut: "ACTIF" }, select: { id: true } })).map((o) => o.id);
  await db.operateur.updateMany({ where: { id: { in: suspendus } }, data: { statut: "SUSPENDU" } });
  await db.pack.create({ data: { id: PACK, nom: "Complet", dureeMinMinutes: 120, dureeMaxMinutes: 120 } });
  secteur = (await db.secteur.create({ data: { nom: `${NOM} Bordeaux`, ville: "Bordeaux", latitude: 44.8378, longitude: -0.5792, rayonKm: 30 } })).id;
  loin = (await db.secteur.create({ data: { nom: `${NOM} Toulouse`, ville: "Toulouse", latitude: 43.6045, longitude: 1.4442, rayonKm: 30 } })).id;
  patron = await laveur("Mathieu", "OWNER", secteur);
  lucie = await laveur("Lucie", "OPERATEUR", secteur);
  karim = await laveur("Karim", "OPERATEUR", secteur);
  toulousain = await laveur("Remi", "OPERATEUR", loin);
});
beforeEach(() => db.operateur.updateMany({ where: { nom: NOM }, data: { dispoAt: null } }));
after(async () => {
  await nettoyer();
  await db.operateur.updateMany({ where: { id: { in: suspendus } }, data: { statut: "ACTIF" } });
  await db.$disconnect();
});

test("le patron est prévenu seul, les autres après son refus, et jamais celui d'une autre ville", async () => {
  const rdv = await reservation();
  assert.deepEqual(await attribuerAutomatiquement(rdv), { attribue: false, motif: "alerte" });
  await publierReservation(rdv);
  assert.deepEqual(await prevenus(rdv.id), [patron]);
  assert.equal((await demandesOuvertes(lucie)).length, 0);
  assert.equal(await lireDemande(rdv.id, lucie), null, "pas encore proposé aux autres");
  assert.equal((await accepterDemande(rdv.id, lucie, "systeme")).ok, false);

  await refuserDemande(rdv.id, patron);
  assert.deepEqual(await prevenus(rdv.id), [patron, lucie, karim].sort());
  assert.equal((await demandesOuvertes(patron)).length, 0, "il a dit non");
  assert.equal((await demandesOuvertes(lucie)).length, 1);
  assert.equal(await lireDemande(rdv.id, toulousain).then((d) => d?.etat), "CLOSE");
});

test("la demande ne livre ni nom, ni rue, ni téléphone, ni prix", async () => {
  const rdv = await reservation();
  await publierReservation(rdv);
  const d = JSON.stringify(await lireDemande(rdv.id, patron));
  assert.match(d, /Mérignac/);
  assert.doesNotMatch(d, /Secrète|Zoé|AlertesTest|0611223344|prix/i);
  const n = await db.notificationPro.findFirstOrThrow({ where: { lien: `/operateur/demandes/${rdv.id}` } });
  assert.equal(n.titre, "Un lavage a été demandé à Mérignac");
  assert.doesNotMatch(n.corps!, /Secrète|Zoé|0611/);
});

test("sans réponse du patron, l'avance écoulée, les autres sont prévenus une seule fois", async () => {
  const rdv = await reservation();
  await publierReservation(rdv);
  await elargirAlertesEchues();
  assert.deepEqual(await prevenus(rdv.id), [patron], "trop tôt");
  await db.alerteLavage.update({ where: { rendezVousId: rdv.id }, data: { elargirAt: new Date(Date.now() - 1000) } });
  await Promise.all([elargirAlertesEchues(), elargirAlerte(rdv.id), elargirAlertesEchues()]);
  assert.equal((await prevenus(rdv.id)).length, 3);
  // Le patron garde le droit de répondre.
  assert.equal((await accepterDemande(rdv.id, patron, "systeme")).ok, true);
});

test("deux laveurs appuient en même temps : un seul l'emporte", async () => {
  const rdv = await reservation();
  await publierReservation(rdv);
  await refuserDemande(rdv.id, patron);
  const reponses = await Promise.all([accepterDemande(rdv.id, lucie, "systeme"), accepterDemande(rdv.id, karim, "systeme")]);
  assert.equal(reponses.filter((r) => r.ok).length, 1);
  const gagnant = reponses[0].ok ? lucie : karim;
  const perdant = gagnant === lucie ? karim : lucie;
  assert.equal((await db.rendezVous.findUniqueOrThrow({ where: { id: rdv.id } })).operateurId, gagnant);
  assert.equal((await lireDemande(rdv.id, gagnant))?.etat, "A_MOI");
  assert.deepEqual(await lireDemande(rdv.id, perdant), { id: rdv.id, etat: "PRISE" });
  assert.deepEqual(await prevenus(rdv.id), [gagnant], "elle disparaît de la cloche des autres");
  assert.equal(await db.notificationPro.count({ where: { type: "DEMANDE_ACCEPTEE", utilisateurId: comptes[patron], lien: `/back-office/rendez-vous/${rdv.id}` } }), 1);
});

test("deux demandes à la même heure : la même personne n'en prend qu'une", async () => {
  const quand = new Date(Date.now() + 400 * 3600000);
  const [a, b] = [await reservation({ dateHeure: quand }), await reservation({ dateHeure: quand })];
  for (const r of [a, b]) {
    await publierReservation(r);
    await refuserDemande(r.id, patron);
  }
  const reponses = await Promise.all([accepterDemande(a.id, lucie, "systeme"), accepterDemande(b.id, lucie, "systeme")]);
  assert.equal(reponses.filter((r) => r.ok).length, 1);
});

test("patron déjà pris à cette heure : les autres sont prévenus tout de suite", async () => {
  const quand = new Date(Date.now() + 500 * 3600000);
  await reservation({ dateHeure: quand, operateurId: patron });
  const rdv = await reservation({ dateHeure: quand });
  await publierReservation(rdv);
  assert.deepEqual(await prevenus(rdv.id), [lucie, karim].sort());
});

test("tout le monde refuse : la direction est appelée à choisir", async () => {
  const rdv = await reservation();
  await publierReservation(rdv);
  for (const o of [patron, lucie, karim]) await refuserDemande(rdv.id, o);
  assert.equal(await db.notificationPro.count({ where: { type: "RDV_SANS_PRENEUR", utilisateurId: comptes[patron], lien: `/back-office/rendez-vous/${rdv.id}` } }), 1);
});

test("un rendez-vous annulé, ou saisi par la direction, n'est proposé à personne", async () => {
  const annule = await reservation();
  await publierReservation(annule);
  await db.rendezVous.update({ where: { id: annule.id }, data: { statut: "ANNULE" } });
  await refuserDemande(annule.id, patron);
  assert.deepEqual(await prevenus(annule.id), [patron]);
  assert.equal((await accepterDemande(annule.id, patron, "systeme")).ok, false);
  const telephone = await reservation({ source: "TELEPHONE" });
  assert.notEqual((await attribuerAutomatiquement(telephone) as { motif: string }).motif, "alerte");
});

test("camions : déclarés, approchés, jamais chez eux ni en mission, oubliés au bout d'une heure", async () => {
  await seDireDisponible(lucie, 44.83861, -0.64362);
  await seDireDisponible(karim, 44.8001, -0.6001); // chez lui
  assert.deepEqual(await camionsDisponibles(), { disponibles: 2, camions: [{ latitude: 44.84, longitude: -0.64 }] });
  const mission = await reservation({ operateurId: lucie, statut: "LAVAGE" });
  assert.equal((await camionsDisponibles()).disponibles, 1);
  // Une mission d'avant-hier jamais clôturée ne la cache pas pour toujours.
  await db.rendezVous.update({ where: { id: mission.id }, data: { dateHeure: new Date(Date.now() - 48 * 3600000) } });
  assert.equal((await camionsDisponibles()).disponibles, 2);
  await db.rendezVous.delete({ where: { id: mission.id } });
  await db.operateur.update({ where: { id: lucie }, data: { dispoAt: new Date(Date.now() - 61 * 60000) } });
  assert.equal(await estDisponible(lucie), false);
  await seRetirer(karim);
  assert.deepEqual(await camionsDisponibles(), { disponibles: 0, camions: [] });
  assert.equal((await db.operateur.findUniqueOrThrow({ where: { id: karim } })).dispoLatitude, null);
});
