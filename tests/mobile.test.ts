/*
 * Application mobile : la session par jeton et le relevé des dégâts.
 *
 * DATABASE_URL doit désigner une base dont le nom contient « test ».
 */
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { signerSession, verifierSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { permissionProRequise, permissionRequise } from "@/lib/permissions";
import { jetonMobile, sessionMobile } from "@/lib/sessionMobile";

if (!/test/.test(process.env.DATABASE_URL ?? "")) {
  throw new Error("Les tests exigent une base de test : DATABASE_URL doit contenir « test ».");
}
process.env.SESSION_SECRET ??= "secret-de-test-uniquement";

const EMAIL = "mobile-test@exemple.fr";
const creer = () =>
  db.utilisateur.create({ data: { email: EMAIL, passwordHash: "empreinte-1", role: "COMMERCIAL" } });

before(async () => {
  await db.utilisateur.deleteMany({ where: { email: EMAIL } });
});
after(async () => {
  await db.utilisateur.deleteMany({ where: { email: EMAIL } });
  await db.$disconnect();
});

test("le jeton mobile suit le compte : rôle, mot de passe, désactivation", async () => {
  const compte = await creer();
  const entete = `Bearer ${await jetonMobile(compte)}`;
  assert.equal((await sessionMobile(entete))?.role, "COMMERCIAL");

  // Le rôle vient de la base, pas du jeton.
  await db.utilisateur.update({ where: { id: compte.id }, data: { role: "COMPTABLE" } });
  assert.equal((await sessionMobile(entete))?.role, "COMPTABLE");

  await db.utilisateur.update({ where: { id: compte.id }, data: { actif: false } });
  assert.equal(await sessionMobile(entete), null);

  await db.utilisateur.update({ where: { id: compte.id }, data: { actif: true, passwordHash: "empreinte-2" } });
  assert.equal(await sessionMobile(entete), null);
});

test("un jeton de navigateur ou illisible n'ouvre pas l'application", async () => {
  const web = await signerSession({ sub: "x", role: "OWNER", operateurId: null, email: "x@exemple.fr" });
  assert.equal(await sessionMobile(`Bearer ${web}`), null);
  assert.equal(await sessionMobile("Bearer n-importe-quoi"), null);
  assert.equal(await sessionMobile("Basic abc"), null);
  // Le site, lui, reconnaît un jeton mobile à sa marque et le refuse.
  const compte = await db.utilisateur.findUniqueOrThrow({ where: { email: EMAIL } });
  assert.equal((await verifierSession(await jetonMobile(compte)))?.mobile, true);
});

test("les lectures mobiles exigent la permission du domaine", () => {
  assert.equal(permissionRequise("/api/direction/accueil"), "planning");
  assert.equal(permissionRequise("/api/direction/factures"), "finances");
  assert.equal(permissionRequise("/api/direction/statistiques"), "finances");
  assert.equal(permissionRequise("/api/direction/clients/abc"), "clients");
  assert.equal(permissionRequise("/api/direction/contrats"), "pro");
  assert.equal(permissionProRequise("/api/pro/mobile/factures"), "factures");
  assert.equal(permissionProRequise("/api/pro/mobile/reserver"), "reserver");
});
