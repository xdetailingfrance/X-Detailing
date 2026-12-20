/*
 * Le prix exact voulu par la direction, la promotion visible avant de créer,
 * et le devis de société sur plusieurs mois.
 *
 * DATABASE_URL doit désigner une base dont le nom contient « test ».
 */
import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { accepterDevis, convertirDevisEnRdv, preparerDevis, trouverDevis } from "@/lib/devis";
import { totauxDevis } from "@/lib/devisSociete";
import { creneauxDisponibles } from "@/lib/disponibilites";
import { dateParis, decalerJour, jourParis } from "@/lib/heure";
import { db, genToken } from "@/lib/db";
import { listerFormulesAVendre } from "@/lib/queries";
import { creerRendezVous } from "@/lib/rendezVous";
import { Prisma } from "@/generated/prisma/client";
import { semerCatalogue } from "../prisma/catalogue";

if (!/test/.test(process.env.DATABASE_URL ?? "")) throw new Error("Les tests exigent une base de test : DATABASE_URL doit contenir « test ».");
for (const cle of ["BREVO_API_KEY", "TWILIO_ACCOUNT_SID", "EXPO_ACCESS_TOKEN"]) delete process.env[cle];

const NOM = "DevisLibre";
let auteur = "";
async function nettoyer() {
  await db.devis.deleteMany({ where: { nomClient: { contains: NOM } } });
  await db.rendezVous.deleteMany({ where: { client: { nom: NOM } } });
  await db.client.deleteMany({ where: { nom: NOM } });
  await db.operateur.deleteMany({ where: { nom: NOM } });
  await db.promotion.deleteMany();
  await db.utilisateur.deleteMany({ where: { email: "auteur@devis-libre.test" } });
}
before(() => semerCatalogue(db));
beforeEach(async () => {
  await nettoyer();
  auteur = (await db.utilisateur.create({ data: { email: "auteur@devis-libre.test", passwordHash: "x", role: "OWNER" } })).id;
});
after(async () => {
  await nettoyer();
  await db.$disconnect();
});

const base = { typeClient: "PARTICULIER", nomClient: `Camille ${NOM}`, telephoneClient: "0612345678", adresse: "Place de la Bourse", ville: "Bordeaux", codePostal: "33000", categorieVehicule: "BERLINE", packId: "pack-concession" };
const societe = { ...base, typeClient: "PRO", raisonSociale: "Garage Test", categorieVehicule: undefined, packId: undefined };
const noel = () => db.promotion.create({ data: { nom: "Noël", type: "POURCENT", valeur: 10, actif: true } });

async function enregistrer(body: Record<string, unknown>) {
  const p = await preparerDevis(body);
  assert.ok(p.ok, p.ok ? "" : p.error);
  const { id } = await db.devis.create({ data: { ...p.donnees, token: genToken(), creeParUtilisateurId: auteur, historique: [], statut: "ENVOYE" } });
  return (await trouverDevis(id))!;
}
async function client() {
  return db.client.create({
    data: { prenom: "Camille", nom: NOM, telephone: "0612345678", adresses: { create: { adresse: "Place de la Bourse", ville: "Bordeaux" } }, vehicules: { create: { categorie: "BERLINE" } } },
    include: { adresses: true, vehicules: true },
  });
}

test("le prix montré avant de créer est celui du rendez-vous, promotion comprise", async () => {
  await noel();
  const tarif = (await listerFormulesAVendre()).find((p) => p.id === "pack-concession")!.tarifs.find((t) => t.categorie === "BERLINE")!;
  assert.equal(tarif.promotion, "Noël");
  assert.ok(tarif.prixPromo! < tarif.prix);
  const c = await client();
  const rdv = { clientId: c.id, vehiculeId: c.vehicules[0].id, adresseId: c.adresses[0].id, packId: "pack-concession", dateHeure: dateParis(decalerJour(jourParis(new Date()), 5), "10:00") };

  const perime = await creerRendezVous({ ...rdv, prixAttendu: tarif.prix });
  assert.equal(perime.ok, false, "un prix qui n'est plus le bon ne crée rien");
  assert.equal(await db.rendezVous.count({ where: { clientId: c.id } }), 0);

  const cree = await creerRendezVous({ ...rdv, prixAttendu: tarif.prixPromo });
  assert.ok(cree.ok && cree.valeur.prixTotal === tarif.prixPromo);
  const libre = await creerRendezVous({ ...rdv, prixNegocie: 87.5, prixAttendu: 87.5 });
  assert.ok(libre.ok && libre.valeur.prixTotal === 87.5);
});

test("un devis porte le prix exact, et part sinon du tarif plein", async () => {
  await noel();
  const plein = await preparerDevis(base);
  const exact = await preparerDevis({ ...base, prixNegocie: 87.5, remisePourcent: 50, fraisDeplacement: 10 });
  assert.ok(plein.ok && exact.ok);
  const { prix } = (await listerFormulesAVendre()).find((p) => p.id === "pack-concession")!.tarifs.find((t) => t.categorie === "BERLINE")!;
  assert.equal(plein.donnees.prixTotal, prix);
  assert.equal(exact.donnees.prixTotal, 87.5, "ni remise ni déplacement ne s'ajoutent au prix fixé");
  assert.equal(exact.donnees.acompte, 8.75);
  assert.equal((await preparerDevis({ ...base, prixNegocie: 5, fraisDeplacement: 10 })).ok, false);
  assert.equal((await preparerDevis({ ...base, prixNegocie: "abc" })).ok, false);
});

test("un devis de société s'additionne seul sur sa durée", async () => {
  const lignes = [
    { libelle: "Extérieur", passages: 1, prixHt: 60, rythme: "MOIS" },
    { libelle: "Extérieur", passages: 3, prixHt: 200, rythme: "MOIS" },
    { libelle: "Remise en état", passages: 1, prixHt: 150.5, rythme: "UNE_FOIS" },
  ];
  const d = await enregistrer({ ...societe, lignes, dureeMois: 6 });
  assert.deepEqual(totauxDevis(d.lignes!, 6), { ht: 1710.5, tva: 342.1, ttc: 2052.6, mensuelHt: 260, passages: 25 });
  assert.equal(d.prixTotal, 2052.6);
  assert.equal(d.avecAcompte, false);
  assert.equal(d.packId, null);

  const ponctuel = await enregistrer({ ...societe, lignes: lignes.slice(0, 2), dureeMois: null });
  assert.equal(ponctuel.prixTotal, 312, "sans durée, chaque ligne compte une fois");

  for (const mauvais of [[], [{ ...lignes[0], libelle: " " }], [{ ...lignes[0], passages: 1.5 }], [{ ...lignes[0], prixHt: "" }], [{ ...lignes[0], prixHt: -1 }]]) {
    assert.equal((await preparerDevis({ ...societe, lignes: mauvais, dureeMois: 6 })).ok, false);
  }
  assert.equal((await preparerDevis({ ...societe, lignes, dureeMois: 2.5 })).ok, false);
  assert.equal((await preparerDevis({ ...base, lignes, dureeMois: 6 })).ok, false, "réservé aux sociétés");
});

test("repasser un devis de société en devis simple efface ses lignes", async () => {
  const d = await enregistrer({ ...societe, lignes: [{ libelle: "Extérieur", passages: 1, prixHt: 60, rythme: "MOIS" }], dureeMois: 3 });
  const p = await preparerDevis({ ...base, typeClient: "PRO" });
  assert.ok(p.ok);
  await db.devis.update({ where: { id: d.id }, data: p.donnees });
  assert.equal(await db.devis.count({ where: { id: d.id, lignes: { equals: Prisma.DbNull }, dureeMois: null } }), 1);
});

test("un devis accepté sans acompte devient un rendez-vous, pas un devis de société", async () => {
  await db.operateur.create({ data: { prenom: "Test", nom: NOM, telephone: "0600000001" } });
  let jour = jourParis(new Date());
  let heures: string[] = [];
  for (let i = 0; i < 9 && !heures.length; i++) heures = await creneauxDisponibles((jour = decalerJour(jour, 2)), 60);
  assert.ok(heures.length, "un créneau libre est nécessaire");
  const quand = dateParis(jour, heures[0]);

  const sans = await enregistrer({ ...base, prixNegocie: 100, avecAcompte: false });
  assert.equal((await convertirDevisEnRdv(sans, quand)).ok, false, "pas avant l'accord du client");
  assert.ok((await accepterDevis(sans)).ok);
  const r = await convertirDevisEnRdv(sans, quand);
  assert.ok(r.ok, r.ok ? "" : r.error);
  assert.equal(Number((await db.rendezVous.findUniqueOrThrow({ where: { id: r.rendezVousId } })).prixTotal), 100);

  const avec = await enregistrer(base);
  await accepterDevis(avec);
  assert.equal((await convertirDevisEnRdv(avec, quand)).ok, false, "un acompte demandé reste dû");

  const pro = await enregistrer({ ...societe, lignes: [{ libelle: "Extérieur", passages: 1, prixHt: 60, rythme: "MOIS" }], dureeMois: 3 });
  assert.ok((await accepterDevis(pro)).ok);
  assert.equal((await convertirDevisEnRdv(pro, quand)).ok, false);
});
