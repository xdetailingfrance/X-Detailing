/*
 * La grille des heures de départ : elle se règle, elle ferme un jour, elle
 * s'applique à la semaine, et le site suit immédiatement.
 *
 * DATABASE_URL doit désigner une base dont le nom contient « test ».
 */
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { db } from "@/lib/db";
import { creneauxDisponibles } from "@/lib/disponibilites";
import { dateParis, decalerJour, jourParis, jourSemaineParis } from "@/lib/heure";
import {
  appliquerATouteLaSemaine,
  enregistrerJour,
  grilleVide,
  heuresDeLaSemaine,
  heuresDuJourSemaine,
  lireGrille,
  phraseGrille,
  type Grille,
} from "@/lib/grilleCreneaux";

if (!/test/.test(process.env.DATABASE_URL ?? ""))
  throw new Error("Les tests exigent une base de test : DATABASE_URL doit contenir « test ».");

const NOM = "GrilleTest";
let grilleInitiale: Grille;
let autres: string[] = [];

/** Un jour de semaine donné, assez loin pour que le délai minimum n'y touche pas. */
function prochain(jourSemaine: number): string {
  let jour = decalerJour(jourParis(new Date()), 2);
  for (let i = 0; i < 14; i += 1) {
    if (jourSemaineParis(dateParis(jour, "12:00")) === jourSemaine) return jour;
    jour = decalerJour(jour, 1);
  }
  throw new Error("jour introuvable");
}

before(async () => {
  // La grille est globale : on la remet exactement comme on l'a trouvée.
  grilleInitiale = await lireGrille();
  await db.operateur.deleteMany({ where: { nom: NOM } });
  autres = (await db.operateur.findMany({ where: { statut: "ACTIF" }, select: { id: true } })).map((o) => o.id);
  await db.operateur.updateMany({ where: { id: { in: autres } }, data: { statut: "SUSPENDU" } });
  await db.operateur.create({
    data: { prenom: "Mathieu", nom: NOM, telephone: "0600000000", statut: "ACTIF", heureDebut: "07:00", heureFin: "20:00" },
  });
});

after(async () => {
  for (const [jourSemaine, heures] of Object.entries(grilleInitiale)) {
    await enregistrerJour(Number(jourSemaine), heures);
  }
  await db.operateur.deleteMany({ where: { nom: NOM } });
  await db.operateur.updateMany({ where: { id: { in: autres } }, data: { statut: "ACTIF" } });
  await db.$disconnect();
});

test("changer les heures d'un jour change ce que le site propose", async () => {
  const mardi = prochain(2);

  assert.ok((await enregistrerJour(2, ["09:30", "14:30"])).ok);
  assert.deepEqual(await creneauxDisponibles(mardi, 60), ["09:30", "14:30"]);

  // Et on change d'avis : quatre départs.
  assert.ok((await enregistrerJour(2, ["08:00", "11:00", "14:00", "18:00"])).ok);
  assert.deepEqual(await creneauxDisponibles(mardi, 60), ["08:00", "11:00", "14:00", "18:00"]);
});

test("un jour sans heure est un jour fermé", async () => {
  const mercredi = prochain(3);
  assert.ok((await enregistrerJour(3, [])).ok);
  assert.deepEqual(await heuresDuJourSemaine(3), []);
  assert.deepEqual(await creneauxDisponibles(mercredi, 60), [], "rien à vendre ce jour-là");
});

test("la même grille s'applique aux sept jours d'un coup", async () => {
  assert.ok((await appliquerATouteLaSemaine(["09:30", "14:30"])).ok);
  const grille = await lireGrille();
  for (let jourSemaine = 0; jourSemaine <= 6; jourSemaine += 1) {
    assert.deepEqual(grille[jourSemaine], ["09:30", "14:30"], `jour ${jourSemaine}`);
  }
  assert.deepEqual(heuresDeLaSemaine(grille), ["09:30", "14:30"]);
});

test("les saisies impossibles sont refusées", async () => {
  assert.equal((await enregistrerJour(2, ["9h30"])).ok, false);
  assert.equal((await enregistrerJour(2, ["25:00"])).ok, false);
  assert.equal((await enregistrerJour(7, ["09:30"])).ok, false);
  assert.equal((await enregistrerJour(2, "09:30")).ok, false);
  const trop = Array.from({ length: 13 }, (_, i) => `${String(i + 6).padStart(2, "0")}:00`);
  assert.equal((await enregistrerJour(2, trop)).ok, false);
});

test("les doublons et le désordre sont rangés", async () => {
  const pose = await enregistrerJour(4, ["14:30", "09:30", "14:30"]);
  assert.ok(pose.ok);
  assert.deepEqual(pose.ok && pose.valeur.heures, ["09:30", "14:30"]);
});

test("une plage réservée aux pros disparaît avec l'heure qui la portait", async () => {
  assert.ok((await enregistrerJour(5, ["08:30", "11:30"])).ok);
  await db.plageReserveePro.upsert({
    where: { jourSemaine_heure: { jourSemaine: 5, heure: "11:30" } },
    update: {},
    create: { jourSemaine: 5, heure: "11:30" },
  });

  const retrait = await enregistrerJour(5, ["08:30"]);
  assert.ok(retrait.ok);
  assert.equal(retrait.ok && retrait.valeur.plagesProEffacees, 1, "l'écran doit pouvoir le dire");
  assert.equal(await db.plageReserveePro.count({ where: { jourSemaine: 5, heure: "11:30" } }), 0);
});

test("la phrase des conditions générales décrit la grille réelle", () => {
  const grille = grilleVide();
  for (const j of [1, 2, 3, 4, 5]) grille[j] = ["08:30", "15:00"];
  grille[6] = ["09:00"];
  assert.equal(
    phraseGrille(grille),
    "8h30 et 15h du lundi au vendredi, 9h le samedi, fermé le dimanche"
  );

  // Deux jours côte à côte gardent chacun leur article.
  const weekend = grilleVide();
  for (const j of [1, 2, 3, 4, 5]) weekend[j] = ["09:30"];
  weekend[6] = ["10:00"];
  weekend[0] = ["10:00"];
  assert.equal(phraseGrille(weekend), "9h30 du lundi au vendredi, 10h le samedi et le dimanche");
});
