/*
 * Congés et repos : un jour ou un créneau bloqué cesse d'être réservable,
 * se libère, et ne touche jamais un rendez-vous déjà promis.
 *
 * DATABASE_URL doit désigner une base dont le nom contient « test ».
 */
import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { db } from "@/lib/db";
import { creneauxDisponibles } from "@/lib/disponibilites";
import { heuresDuJourSemaine } from "@/lib/grilleCreneaux";
import { dateParis, decalerJour, jourParis } from "@/lib/heure";
import { creerRendezVous } from "@/lib/rendezVous";
import {
  indisponibilitesOperateur,
  operateurIndisponible,
  poserIndisponibilite,
  retirerIndisponibilite,
} from "@/lib/indisponibilites";

if (!/test/.test(process.env.DATABASE_URL ?? ""))
  throw new Error("Les tests exigent une base de test : DATABASE_URL doit contenir « test ».");

const NOM = "IndispoTest";
// Un mardi, trois jours plus loin au moins : le délai minimum ne doit pas
// fermer le premier départ, et le jour ne doit être ni samedi ni dimanche.
function prochainMardi(): string {
  let jour = jourParis(new Date());
  for (let i = 0; i < 14; i += 1) {
    jour = decalerJour(jour, 1);
    const d = dateParis(jour, "12:00");
    if (d.getTime() - Date.now() > 3 * 86400000 && new Date(d).getUTCDay() === 2) return jour;
  }
  throw new Error("aucun mardi trouvé");
}

let autres: string[] = [];

const nettoyer = async () => {
  const miens = await db.operateur.findMany({ where: { nom: NOM }, select: { id: true } });
  await db.rendezVous.deleteMany({ where: { operateurId: { in: miens.map((o) => o.id) } } });
  await db.operateur.deleteMany({ where: { nom: NOM } });
  await db.client.deleteMany({ where: { nom: NOM } });
};

const creer = (prenom: string) =>
  db.operateur.create({
    data: {
      prenom,
      nom: NOM,
      telephone: "0600000000",
      statut: "ACTIF",
      heureDebut: "07:45",
      heureFin: "18:00",
    },
  });

before(async () => {
  await nettoyer();
  // Seuls les opérateurs de ce test comptent : sinon un collègue libre
  // garderait les créneaux ouverts et le test ne prouverait rien.
  autres = (await db.operateur.findMany({ where: { statut: "ACTIF" }, select: { id: true } })).map((o) => o.id);
  await db.operateur.updateMany({ where: { id: { in: autres } }, data: { statut: "SUSPENDU" } });
});

// Chaque test repart d'une équipe vide : un opérateur laissé par le test
// précédent garderait les créneaux ouverts et prouverait le contraire de ce
// qu'on cherche.
beforeEach(nettoyer);

after(async () => {
  await nettoyer();
  await db.operateur.updateMany({ where: { id: { in: autres } }, data: { statut: "ACTIF" } });
  await db.$disconnect();
});

test("une journée bloquée n'est plus réservable, et se rouvre quand on la libère", async () => {
  const o = await creer("Mathieu");
  const jour = prochainMardi();

  // La grille réglée au back-office, pas une liste recopiée ici : le jour
  // où les horaires changent, le test suit au lieu de figer les anciens.
  const grilleDuJour = await heuresDuJourSemaine(2);
  const avant = await creneauxDisponibles(jour, 60);
  assert.deepEqual(avant, grilleDuJour, "au départ, tous les créneaux du jour sont ouverts");

  const pose = await poserIndisponibilite({ operateurId: o.id, jour, motif: "Vacances" });
  assert.ok(pose.ok, !pose.ok ? pose.erreur : "");
  assert.equal(pose.ok && pose.valeur.rendezVousPlaces, 0);

  assert.deepEqual(await creneauxDisponibles(jour, 60), [], "la journée entière est fermée");
  // Le lendemain n'est pas concerné : un congé ne déborde pas.
  assert.ok((await creneauxDisponibles(decalerJour(jour, 1), 60)).length > 0);

  const liste = await indisponibilitesOperateur(o.id, jour);
  assert.equal(liste.length, 1);
  assert.equal(liste[0].jour, jour, "le jour relu est bien celui qui a été posé");
  assert.equal(liste[0].heure, null);
  assert.equal(liste[0].motif, "Vacances");

  assert.ok((await retirerIndisponibilite(liste[0].id)).ok);
  assert.deepEqual(await creneauxDisponibles(jour, 60), grilleDuJour, "tout rouvre");
});

test("un seul créneau bloqué laisse les autres ouverts", async () => {
  const o = await creer("Repos");
  const jour = prochainMardi();

  const grilleDuJour = await heuresDuJourSemaine(2);
  const bloquee = grilleDuJour[1];
  assert.ok((await poserIndisponibilite({ operateurId: o.id, jour, heure: bloquee })).ok);
  const restants = await creneauxDisponibles(jour, 60);
  assert.deepEqual(restants, grilleDuJour.filter((h) => h !== bloquee));

  // Et l'affectation voit la même chose que le site.
  assert.equal(await operateurIndisponible(o.id, dateParis(jour, bloquee)), true);
  assert.equal(await operateurIndisponible(o.id, dateParis(jour, grilleDuJour[0])), false);
});

test("le même blocage ne se pose pas deux fois", async () => {
  const o = await creer("Doublon");
  const jour = prochainMardi();
  assert.ok((await poserIndisponibilite({ operateurId: o.id, jour })).ok);
  const encore = await poserIndisponibilite({ operateurId: o.id, jour });
  assert.equal(encore.ok, false);
  assert.match(encore.ok ? "" : encore.erreur, /existe déjà/);
});

test("un congé ne touche pas un rendez-vous déjà pris, et le signale", async () => {
  const o = await creer("Promesse");
  const jour = prochainMardi();
  const client = await db.client.create({
    data: {
      prenom: "Indispo",
      nom: NOM,
      telephone: "0600000002",
      adresses: { create: { adresse: "1 rue du Test", ville: "Bordeaux", codePostal: "33000" } },
      vehicules: { create: { marque: "VW", modele: "Polo", immatriculation: "II-111-II", categorie: "CITADINE" } },
    },
    include: { adresses: true, vehicules: true },
  });
  // Par le vrai chemin de création : un rendez-vous forgé à la main ne
  // prouverait rien sur ce que le planning contient réellement.
  const creation = await creerRendezVous({
    clientId: client.id,
    adresseId: client.adresses[0].id,
    vehiculeId: client.vehicules[0].id,
    packId: "pack-concession",
    dateHeure: dateParis(jour, "08:30"),
  });
  assert.ok(creation.ok, !creation.ok ? creation.erreur : "");
  const rdv = await db.rendezVous.update({
    where: { id: creation.valeur.id },
    data: { operateurId: o.id },
    select: { id: true },
  });

  const pose = await poserIndisponibilite({ operateurId: o.id, jour, motif: "Imprévu" });
  assert.ok(pose.ok, !pose.ok ? pose.erreur : "");
  assert.equal(pose.ok && pose.valeur.rendezVousPlaces, 1, "l'écran doit pouvoir le dire");

  const survivant = await db.rendezVous.findUnique({ where: { id: rdv.id }, select: { statut: true } });
  assert.equal(survivant?.statut, "EN_ATTENTE", "le rendez-vous promis reste au planning");
});

test("le congé d'un seul opérateur ne ferme pas la journée si un autre travaille", async () => {
  const absent = await creer("Absent");
  await creer("Present");
  const jour = prochainMardi();

  assert.ok((await poserIndisponibilite({ operateurId: absent.id, jour })).ok);
  assert.deepEqual(
    await creneauxDisponibles(jour, 60),
    await heuresDuJourSemaine(2),
    "le collègue libre garde les créneaux ouverts"
  );
});

test("un jour mal formé est refusé", async () => {
  const o = await creer("Format");
  assert.equal((await poserIndisponibilite({ operateurId: o.id, jour: "29/12/2026" })).ok, false);
  assert.equal((await poserIndisponibilite({ operateurId: o.id, jour: "2026-12-29", heure: "midi" })).ok, false);
  assert.equal((await poserIndisponibilite({ operateurId: "inconnu", jour: "2026-12-29" })).ok, false);
});
