/**
 * L'accès d'un laveur de l'équipe : la direction lui envoie un lien, il
 * choisit lui-même son mot de passe. Personne d'autre ne le connaît.
 * Les licenciés ont le leur, lié à leur dossier (src/lib/licencies.ts).
 */
import { createHash, randomBytes } from "node:crypto";
import { journaliser } from "@/lib/audit";
import { hashMotDePasse } from "@/lib/auth";
import { db } from "@/lib/db";
import { emailAccesLaveur } from "@/lib/email";
import type { Resultat } from "@/lib/licencies";

const refus = (erreur: string) => ({ ok: false as const, erreur });
const DUREE_JOURS = 7;
const empreinte = (jeton: string) => createHash("sha256").update(jeton).digest("hex");

/** Envoie le lien, ou le renvoie : l'ancien ne vaut alors plus rien. */
export async function envoyerAccesLaveur(operateurId: string, adresse: string, acteur: Parameters<typeof journaliser>[0]["acteur"]): Promise<Resultat<{ lien: string; envoye: boolean }>> {
  const email = adresse.trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return refus("Indiquez une adresse e-mail valide.");
  const o = await db.operateur.findUnique({ where: { id: operateurId }, include: { utilisateur: { select: { id: true } }, licencie: { select: { id: true } } } });
  if (!o) return refus("Laveur introuvable.");
  if (o.licencie) return refus("C'est un licencié : envoyez son accès depuis la page Réseau.");
  if (o.utilisateur) return refus("Ce laveur a déjà créé son accès.");
  if (await db.utilisateur.findUnique({ where: { email }, select: { id: true } })) return refus("Un compte existe déjà avec cette adresse. Il en faut une autre.");
  const jeton = randomBytes(32).toString("base64url");
  await db.operateur.update({ where: { id: operateurId }, data: { email, accesJetonHash: empreinte(jeton), accesExpireLe: new Date(Date.now() + DUREE_JOURS * 86400000) } });
  await journaliser({ acteur, action: "ACCES_LAVEUR_ENVOYE", entite: "Operateur", entiteId: operateurId, details: { email } });
  const { envoye } = await emailAccesLaveur({ id: o.id, prenom: o.prenom, nom: o.nom, email }, jeton);
  return { ok: true, valeur: { lien: `/licence/acces/${jeton}`, envoye } };
}

/** Le laveur à qui ce lien appartient. Suspendu, il peut se connecter : il ne reçoit simplement rien. */
export const laveurParJeton = (jeton: string) =>
  db.operateur.findFirst({ where: { accesJetonHash: empreinte(jeton), accesExpireLe: { gt: new Date() }, email: { not: null }, utilisateur: { is: null } } });

export async function creerAccesLaveur(jeton: string, motDePasse: string): Promise<Resultat> {
  if (motDePasse.length < 10) return refus("Le mot de passe doit faire au moins 10 caractères.");
  const o = await laveurParJeton(jeton);
  if (!o?.email) return refus("Ce lien n'est plus valable. Demandez-en un nouveau à X Detailing.");
  const email = o.email;
  const passwordHash = await hashMotDePasse(motDePasse);
  try {
    const compte = await db.$transaction(async (tx) => {
      const { count } = await tx.operateur.updateMany({ where: { id: o.id, accesJetonHash: empreinte(jeton) }, data: { accesJetonHash: null, accesExpireLe: null } });
      if (count === 0) throw new Error("Ce lien a déjà servi.");
      return tx.utilisateur.create({ data: { email, passwordHash, role: "OPERATEUR", operateurId: o.id, nom: `${o.prenom} ${o.nom}` } });
    });
    await journaliser({ acteur: { sub: compte.id, email: compte.email }, action: "COMPTE_LAVEUR_CREE", entite: "Operateur", entiteId: o.id });
    return { ok: true, valeur: null };
  } catch {
    return refus("Ce lien a déjà servi, ou cette adresse a déjà un compte.");
  }
}
