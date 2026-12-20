/**
 * Comptes des particuliers.
 *
 * L'adresse e-mail est prouvée par un code AVANT que le compte existe : c'est
 * elle qui ouvre l'historique des lavages, et une adresse seulement déclarée
 * donnerait les rendez-vous et le domicile de quelqu'un d'autre.
 *
 * Aucune réponse ne dit si une adresse a déjà un compte : la différence n'est
 * écrite que dans l'e-mail envoyé à son propriétaire.
 */
import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { journaliser } from "@/lib/audit";
import { hashMotDePasse, verifierMotDePasse } from "@/lib/auth";
import { chiffresTelephone, obstacleSuppressionClient } from "@/lib/clients";
import { db } from "@/lib/db";
import { emailCodeCompte, emailCompteExistant } from "@/lib/email";
import type { Utilisateur } from "@/lib/types";

export const DUREE_CODE_MINUTES = 15;
const MAX_ESSAIS = 5;
const MAX_ENVOIS_PAR_HEURE = 4;
const MIN_MOT_DE_PASSE = 10;

type Usage = "INSCRIPTION" | "MOT_DE_PASSE";
type Inscription = { prenom: string; nom: string; telephone: string; passwordHash: string };
export type Reponse<T> = { ok: true; valeur: T } | { ok: false; status: number; error: string };
const refus = (status: number, error: string) => ({ ok: false as const, status, error });

const texte = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const lireEmail = (v: unknown) => {
  const email = texte(v, 200).toLowerCase();
  return /^[^@\s<>"]+@[^@\s<>"]+\.[^@\s<>"]+$/.test(email) ? email : null;
};

/** Les coordonnées d'un particulier, ou le message qui dit ce qui manque. */
export function lireCoordonnees(corps: Record<string, unknown> | null): { prenom: string; nom: string; telephone: string } | string {
  const prenom = texte(corps?.prenom, 60);
  const nom = texte(corps?.nom, 60);
  const telephone = texte(corps?.telephone, 20);
  if (!prenom || !nom) return "Indiquez votre prénom et votre nom.";
  if (!/^0\d{9}$/.test(chiffresTelephone(telephone))) return "Numéro de téléphone invalide.";
  return { prenom, nom, telephone };
}

function motDePasseInvalide(valeur: unknown): string | null {
  if (typeof valeur !== "string" || valeur.length < MIN_MOT_DE_PASSE) return `Le mot de passe doit faire au moins ${MIN_MOT_DE_PASSE} caractères.`;
  // bcrypt ignore ce qui dépasse 72 octets : mieux vaut le dire.
  return Buffer.byteLength(valeur) > 72 ? "Ce mot de passe est trop long." : null;
}

// Six chiffres se retrouvent par essais à partir d'une simple empreinte : le
// secret du serveur y est mêlé.
function empreinte(email: string, usage: Usage, code: string) {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error("SESSION_SECRET manquant : voir .env.example");
  return createHmac("sha256", secret).update(`${usage}:${email}:${code}`).digest("hex");
}

/**
 * Enregistre un code et l'envoie. Quand la demande ne peut pas aboutir
 * (compte déjà pris, ou inconnu), tout se passe pareil vu de l'extérieur,
 * mais le code naît déjà consommé.
 */
async function emettreCode(email: string, usage: Usage, donnees: Inscription | null, existant: boolean): Promise<Reponse<null>> {
  const depuis = new Date(Date.now() - 3600000);
  if ((await db.codeCompte.count({ where: { email, createdAt: { gte: depuis } } })) >= MAX_ENVOIS_PAR_HEURE) {
    return refus(429, "Trop de codes demandés pour cette adresse. Réessayez dans une heure.");
  }
  // Les demandes périmées portent un mot de passe haché et un téléphone :
  // elles ne se gardent pas.
  await db.codeCompte.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - 86400000) } } });

  const code = String(randomInt(0, 1000000)).padStart(6, "0");
  // Un nouveau code périme les précédents.
  await db.codeCompte.updateMany({ where: { email, usage, utiliseLe: null }, data: { utiliseLe: new Date() } });
  const utile = usage === "INSCRIPTION" ? !existant : existant;
  await db.codeCompte.create({
    data: {
      email,
      usage,
      codeHash: empreinte(email, usage, code),
      donnees: donnees && utile ? donnees : undefined,
      expireLe: new Date(Date.now() + DUREE_CODE_MINUTES * 60000),
      utiliseLe: utile ? null : new Date(),
    },
  });

  if (utile) {
    // En développement, sans messagerie, le code se lit dans le terminal.
    if (process.env.NODE_ENV === "development" && !process.env.BREVO_API_KEY) {
      console.info(`[développement] code ${usage} pour ${email} : ${code}`);
      return { ok: true, valeur: null };
    }
    const { envoye } = await emailCodeCompte({ destinataire: email, code, usage, minutes: DUREE_CODE_MINUTES });
    if (!envoye) return refus(502, "L'e-mail n'a pas pu partir. Réessayez dans quelques minutes.");
  } else if (usage === "INSCRIPTION") {
    await emailCompteExistant(email);
  }
  return { ok: true, valeur: null };
}

/** Consomme le code : une seule fois, cinq essais au plus, même simultanés. */
async function consommerCode(emailBrut: unknown, usage: Usage, codeBrut: unknown): Promise<Reponse<{ email: string; donnees: Inscription | null }>> {
  const invalide = refus(400, "Code invalide ou expiré.");
  const email = lireEmail(emailBrut);
  const code = texte(codeBrut, 12).replace(/\s/g, "");
  if (!email || !/^\d{6}$/.test(code)) return invalide;

  const ligne = await db.codeCompte.findFirst({
    where: { email, usage, utiliseLe: null, expireLe: { gt: new Date() } },
    orderBy: { createdAt: "desc" },
  });
  if (!ligne) return invalide;
  // L'essai est décompté avant la comparaison, par une écriture conditionnelle.
  const essai = await db.codeCompte.updateMany({ where: { id: ligne.id, essais: { lt: MAX_ESSAIS } }, data: { essais: { increment: 1 } } });
  if (essai.count === 0) return refus(429, "Trop d'essais. Demandez un nouveau code.");
  if (!timingSafeEqual(Buffer.from(ligne.codeHash), Buffer.from(empreinte(email, usage, code)))) return invalide;

  const pris = await db.codeCompte.updateMany({ where: { id: ligne.id, utiliseLe: null }, data: { utiliseLe: new Date() } });
  if (pris.count === 0) return invalide;
  return { ok: true, valeur: { email, donnees: ligne.donnees as Inscription | null } };
}

export async function demanderInscription(corps: Record<string, unknown> | null): Promise<Reponse<null>> {
  const coordonnees = lireCoordonnees(corps);
  if (typeof coordonnees === "string") return refus(400, coordonnees);
  const email = lireEmail(corps?.email);
  if (!email) return refus(400, "Adresse e-mail invalide.");
  const erreur = motDePasseInvalide(corps?.motDePasse);
  if (erreur) return refus(400, erreur);

  // Haché dans tous les cas : une réponse plus rapide trahirait un compte existant.
  const passwordHash = await hashMotDePasse(corps!.motDePasse as string);
  const existant = await db.utilisateur.findUnique({ where: { email }, select: { id: true } });
  return emettreCode(email, "INSCRIPTION", { ...coordonnees, passwordHash }, Boolean(existant));
}

export async function confirmerInscription(corps: Record<string, unknown> | null): Promise<Reponse<Utilisateur>> {
  const code = await consommerCode(corps?.email, "INSCRIPTION", corps?.code);
  if (!code.ok) return code;
  const { email, donnees } = code.valeur;
  if (!donnees) return refus(400, "Code invalide ou expiré.");
  try {
    const compte = await db.utilisateur.create({
      data: { email, role: "CLIENT", passwordHash: donnees.passwordHash, prenom: donnees.prenom, nom: donnees.nom, telephone: donnees.telephone },
    });
    // Le mot de passe haché n'a plus rien à faire dans la demande.
    await db.codeCompte.deleteMany({ where: { email, usage: "INSCRIPTION" } });
    await journaliser({ acteur: { sub: compte.id, email }, action: "COMPTE_CLIENT_CREE", entite: "Utilisateur", entiteId: compte.id });
    return { ok: true, valeur: compte };
  } catch {
    return refus(409, "Ce compte existe déjà. Connectez-vous.");
  }
}

/** Réservé aux particuliers : les comptes de la maison ne se rouvrent pas par e-mail. */
export async function demanderNouveauMotDePasse(corps: Record<string, unknown> | null): Promise<Reponse<null>> {
  const email = lireEmail(corps?.email);
  if (!email) return refus(400, "Adresse e-mail invalide.");
  const compte = await db.utilisateur.findFirst({ where: { email, role: "CLIENT", actif: true }, select: { id: true } });
  return emettreCode(email, "MOT_DE_PASSE", null, Boolean(compte));
}

export async function changerMotDePasse(corps: Record<string, unknown> | null): Promise<Reponse<Utilisateur>> {
  // Vérifié avant le code : un mot de passe trop court ne doit pas le brûler.
  const erreur = motDePasseInvalide(corps?.motDePasse);
  if (erreur) return refus(400, erreur);
  const code = await consommerCode(corps?.email, "MOT_DE_PASSE", corps?.code);
  if (!code.ok) return code;
  const compte = await db.utilisateur.findFirst({ where: { email: code.valeur.email, role: "CLIENT", actif: true } });
  if (!compte) return refus(400, "Code invalide ou expiré.");
  const apres = await db.utilisateur.update({ where: { id: compte.id }, data: { passwordHash: await hashMotDePasse(corps!.motDePasse as string) } });
  // Les anciennes sessions tombent : leurs téléphones ne sonnent plus non plus.
  await db.appareilMobile.deleteMany({ where: { utilisateurId: compte.id } });
  await journaliser({ acteur: { sub: compte.id, email: compte.email }, action: "MOT_DE_PASSE_CHANGE", entite: "Utilisateur", entiteId: compte.id });
  return { ok: true, valeur: apres };
}

/**
 * Supprime le compte. Les lavages et les factures restent : ce sont les
 * pièces de l'entreprise. Ils ne sont simplement plus reliés à un compte.
 */
export async function supprimerCompte(compte: Utilisateur, motDePasse: unknown): Promise<Reponse<null>> {
  if (typeof motDePasse !== "string" || !(await verifierMotDePasse(motDePasse, compte.passwordHash))) {
    return refus(400, "Mot de passe incorrect.");
  }
  await db.codeCompte.deleteMany({ where: { email: compte.email } });
  // Sans lavage prévu ou réalisé, rien n'oblige à garder la fiche : ses
  // adresses et véhicules partent avec elle.
  const clientId = compte.clientId;
  await db.$transaction(async (tx) => {
    await tx.utilisateur.delete({ where: { id: compte.id } });
    if (!clientId || (await obstacleSuppressionClient(clientId, tx))) return;
    const garder = await tx.client.count({
      where: { id: clientId, OR: [{ rendezVous: { some: { statut: { not: "ANNULE" } } } }, { entreprise: { isNot: null } }] },
    });
    if (garder > 0) return;
    await tx.rendezVous.deleteMany({ where: { clientId } });
    await tx.client.delete({ where: { id: clientId } });
  });
  await journaliser({ acteur: { sub: null, email: compte.email }, action: "COMPTE_CLIENT_SUPPRIME", entite: "Utilisateur", entiteId: compte.id });
  return { ok: true, valeur: null };
}
