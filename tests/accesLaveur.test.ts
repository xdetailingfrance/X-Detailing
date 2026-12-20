/*
 * L'accès d'un laveur de l'équipe, du lien envoyé à la connexion, et la
 * preuve qu'un laveur suspendu n'ouvre aucun créneau.
 *
 * DATABASE_URL doit désigner une base dont le nom contient « test ».
 */
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { creerAccesLaveur, envoyerAccesLaveur, laveurParJeton } from "@/lib/accesLaveur";
import { db } from "@/lib/db";
import { creneauxDisponibles } from "@/lib/disponibilites";
import { decalerJour, jourParis } from "@/lib/heure";
import { identifier } from "@/lib/identification";

if (!/test/.test(process.env.DATABASE_URL ?? "")) throw new Error("Les tests exigent une base de test : DATABASE_URL doit contenir « test ».");
process.env.SESSION_SECRET ??= "secret-de-test-uniquement";
delete process.env.BREVO_API_KEY;

const NOM = "AccesTest", MDP = "mot-de-passe-test";
const nettoyer = async () => {
  await db.utilisateur.deleteMany({ where: { email: { endsWith: "@acces.test" } } });
  await db.operateur.deleteMany({ where: { nom: NOM } });
};
const creer = (prenom: string) => db.operateur.create({ data: { prenom, nom: NOM, telephone: "0600000000", statut: "SUSPENDU" } });
const jetonDe = (r: Awaited<ReturnType<typeof envoyerAccesLaveur>>) => {
  assert.ok(r.ok, r.ok ? "" : r.erreur);
  return r.valeur.lien.split("/").at(-1)!;
};

before(nettoyer);
after(async () => {
  await nettoyer();
  await db.$disconnect();
});

test("le lien sert une fois, le renvoyer périme l'ancien, et le laveur se connecte", async () => {
  const o = await creer("Lucas");
  assert.equal((await envoyerAccesLaveur(o.id, "pas-une-adresse", "systeme")).ok, false);
  const ancien = jetonDe(await envoyerAccesLaveur(o.id, " Lucas@Acces.test ", "systeme"));
  const bon = jetonDe(await envoyerAccesLaveur(o.id, "lucas@acces.test", "systeme"));
  assert.equal((await creerAccesLaveur(ancien, MDP)).ok, false, "l'ancien lien est périmé");
  assert.equal((await creerAccesLaveur(bon, "court")).ok, false);
  const deux = await Promise.all([creerAccesLaveur(bon, MDP), creerAccesLaveur(bon, MDP)]);
  assert.equal(deux.filter((r) => r.ok).length, 1, "un seul compte");
  const compte = await db.utilisateur.findUniqueOrThrow({ where: { email: "lucas@acces.test" } });
  assert.equal(compte.role, "OPERATEUR");
  assert.equal(compte.operateurId, o.id);
  assert.equal((await identifier({ email: "lucas@acces.test", motDePasse: MDP })).ok, true);
  assert.equal((await envoyerAccesLaveur(o.id, "autre@acces.test", "systeme")).ok, false, "son accès existe déjà");
});

test("un lien expiré ou inconnu n'ouvre rien", async () => {
  const o = await creer("Emma");
  const jeton = jetonDe(await envoyerAccesLaveur(o.id, "emma@acces.test", "systeme"));
  await db.operateur.update({ where: { id: o.id }, data: { accesExpireLe: new Date(Date.now() - 1000) } });
  assert.equal(await laveurParJeton(jeton), null);
  assert.equal((await creerAccesLaveur(jeton, MDP)).ok, false);
  assert.equal(await laveurParJeton(""), null);
});

test("une adresse déjà prise est refusée, même prise après l'envoi", async () => {
  const o = await creer("Nora");
  const jeton = jetonDe(await envoyerAccesLaveur(o.id, "nora@acces.test", "systeme"));
  await db.utilisateur.create({ data: { email: "nora@acces.test", passwordHash: "x", role: "CLIENT" } });
  assert.equal((await creerAccesLaveur(jeton, MDP)).ok, false);
  assert.equal((await envoyerAccesLaveur(o.id, "nora@acces.test", "systeme")).ok, false);
  assert.equal((await db.utilisateur.findUniqueOrThrow({ where: { email: "nora@acces.test" } })).role, "CLIENT", "le compte existant n'est pas touché");
});

test("un laveur suspendu n'ouvre aucun créneau aux clients", async () => {
  const actifs = (await db.operateur.findMany({ where: { statut: "ACTIF" }, select: { id: true } })).map((o) => o.id);
  await db.operateur.updateMany({ where: { id: { in: actifs } }, data: { statut: "SUSPENDU" } });
  try {
    await creer("Seul");
    for (const j of [3, 4, 5]) assert.deepEqual(await creneauxDisponibles(decalerJour(jourParis(new Date()), j), 60), []);
  } finally {
    await db.operateur.updateMany({ where: { id: { in: actifs } }, data: { statut: "ACTIF" } });
  }
});
