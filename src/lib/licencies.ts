/**
 * La vie d'un licencié : il s'inscrit, la direction le valide et lui confie un
 * secteur, il crée son accès et son compte Stripe, puis les missions arrivent.
 */
import { createHash, randomBytes } from "node:crypto";
import { journaliser } from "@/lib/audit";
import { hashMotDePasse } from "@/lib/auth";
import { terrainMaison } from "@/lib/bareme";
import { relireCompte } from "@/lib/connect";
import { db } from "@/lib/db";
import { emailAccesLicencie, emailCandidatureLicencie } from "@/lib/email";
import { geocoderAdresse, haversineKm } from "@/lib/geo";
import { jourParis } from "@/lib/heure";
import { notifier } from "@/lib/notificationsPro";
import { direction, sansBloquer } from "@/lib/notificationsRdv";
import { normaliserSiret, siretValide } from "@/lib/pro";
import type { Licencie } from "@/generated/prisma/client";

export type Resultat<T = null> = { ok: true; valeur: T } | { ok: false; erreur: string };
type Acteur = Parameters<typeof journaliser>[0]["acteur"];

const refus = (erreur: string) => ({ ok: false as const, erreur });
const DUREE_ACCES_JOURS = 7;
const empreinte = (jeton: string) => createHash("sha256").update(jeton).digest("hex");
const JOUR = /^\d{4}-\d{2}-\d{2}$/;

/** Clé de contrôle (Luhn) : ce numéro figurera sur des factures. */
const cleJuste = (siret: string) =>
  [...siret].reduce((s, c, i) => s + (i % 2 ? Number(c) : [0, 2, 4, 6, 8, 1, 3, 5, 7, 9][Number(c)]), 0) % 10 === 0;

function age(naissance: string) {
  const [a, m, j] = jourParis(new Date()).split("-").map(Number);
  const [na, nm, nj] = naissance.split("-").map(Number);
  return a - na - (m < nm || (m === nm && j < nj) ? 1 : 0);
}

/** Une candidature publique. Elle n'ouvre aucun accès. */
export async function candidater(brut: Record<string, unknown>): Promise<Resultat<{ id: string }>> {
  const t = (cle: string, max = 120) => String(brut[cle] ?? "").trim().slice(0, max);
  const siret = normaliserSiret(t("siret"));
  const email = t("email").toLowerCase();
  const naissance = t("dateNaissance", 10);
  const assujettiTva = t("assujettiTva") === "oui";
  const numeroTva = t("numeroTva", 20).replace(/\s/g, "").toUpperCase();
  const statutJuridique = t("statutJuridique") === "SOCIETE" ? ("SOCIETE" as const) : ("AUTO_ENTREPRENEUR" as const);
  for (const [cle, nom] of [["prenom", "prénom"], ["nom", "nom"], ["raisonSociale", "nom de l'entreprise"], ["adresse", "adresse"], ["ville", "ville"]] as const) {
    if (t(cle).length < 2) return refus(`Indiquez votre ${nom}.`);
  }
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return refus("Adresse e-mail invalide.");
  if (t("telephone").replace(/\D/g, "").length < 10) return refus("Numéro de téléphone invalide.");
  if (!/^\d{5}$/.test(t("codePostal"))) return refus("Code postal invalide (5 chiffres).");
  if (!siretValide(siret) || !cleJuste(siret)) return refus("SIRET invalide : vérifiez les 14 chiffres.");
  if (!JOUR.test(naissance) || Number.isNaN(Date.parse(naissance)) || age(naissance) < 18 || age(naissance) > 100) return refus("Date de naissance invalide : il faut être majeur.");
  if (assujettiTva && !/^FR[0-9A-Z]{2}\d{9}$/.test(numeroTva)) return refus("Numéro de TVA invalide (FR suivi de 11 caractères).");

  const donnees = {
    prenom: t("prenom", 60), nom: t("nom", 60), email, telephone: t("telephone", 20), dateNaissance: new Date(naissance),
    raisonSociale: t("raisonSociale"), statutJuridique, siret, assujettiTva, numeroTva: assujettiTva ? numeroTva : null,
    adresse: t("adresse", 160), codePostal: t("codePostal", 5), ville: t("ville", 80),
    villeSouhaitee: t("villeSouhaitee", 80) || null, message: t("message", 1000) || null,
  };
  const existant = await db.licencie.findUnique({ where: { siret } });
  // On ne dit pas à un inconnu si ce SIRET est déjà des nôtres, et sa
  // candidature ne réécrit jamais une fiche en cours.
  if (existant && existant.statut !== "REFUSE") return { ok: true, valeur: { id: "" } };
  const l = existant
    ? await db.licencie.update({ where: { id: existant.id }, data: { ...donnees, statut: "EN_ATTENTE", assuranceChemin: null, assuranceExpireLe: null } })
    : await db.licencie.create({ data: donnees });
  await journaliser({ acteur: "client", action: "CANDIDATURE_LICENCIE", entite: "Licencie", entiteId: l.id });
  await sansBloquer(() => emailCandidatureLicencie(l));
  await sansBloquer(async () =>
    notifier(await proprietaires(), {
      type: "CANDIDATURE_LICENCIE",
      titre: "Une candidature de licencié est arrivée",
      corps: l.villeSouhaitee ? `Ville souhaitée : ${l.villeSouhaitee}.` : "À lire et à valider.",
      lien: `/back-office/reseau/licencies/${l.id}`,
    })
  );
  return { ok: true, valeur: { id: l.id } };
}

const proprietaires = async () => {
  const ids = await direction();
  return (await db.utilisateur.findMany({ where: { id: { in: ids }, role: "OWNER" }, select: { id: true } })).map((u) => u.id);
};

/** Ce qui manque au dossier avant de pouvoir l'accepter. */
export function dossierIncomplet(l: Pick<Licencie, "assuranceChemin" | "assuranceExpireLe">) {
  return [
    !l.assuranceChemin && "attestation d'assurance RC pro",
    !l.assuranceExpireLe && "date de fin de l'assurance",
    l.assuranceExpireLe && l.assuranceExpireLe < new Date() && "assurance expirée",
  ].filter((x): x is string => Boolean(x));
}

/** Confie un secteur. Un secteur n'a jamais deux licenciés. */
export async function confierSecteur(licencieId: string, secteurId: string, acteur: Acteur): Promise<Resultat> {
  const l = await db.licencie.findUnique({ where: { id: licencieId } });
  if (!l || l.statut !== "ACTIF") return refus("Validez d'abord ce licencié.");
  const { count } = await db.secteur.updateMany({ where: { id: secteurId, reseau: true, licencieId: null }, data: { licencieId } });
  if (count === 0) return refus("Ce secteur a déjà un licencié, ou n'est pas un secteur du réseau.");
  if (l.operateurId) await db.operateur.update({ where: { id: l.operateurId }, data: { secteurId } });
  await journaliser({ acteur, action: "SECTEUR_CONFIE", entite: "Secteur", entiteId: secteurId, details: { licencieId } });
  return { ok: true, valeur: null };
}

/** Accepte le dossier, crée la fiche du laveur, confie le secteur et envoie l'accès. */
export async function validerLicencie(licencieId: string, secteurId: string, tauxPourcent: number, acteur: Acteur): Promise<Resultat<{ lien: string; envoye: boolean }>> {
  const l = await db.licencie.findUnique({ where: { id: licencieId } });
  if (!l) return refus("Licencié introuvable.");
  if (l.statut === "ACTIF") return refus("Ce licencié est déjà actif.");
  const manque = dossierIncomplet(l);
  if (manque.length) return refus(`Dossier incomplet : ${manque.join(", ")}.`);
  if (!Number.isFinite(tauxPourcent) || tauxPourcent < 0 || tauxPourcent > 100) return refus("Indiquez la part X Detailing, entre 0 et 100 %.");
  if (await db.utilisateur.findUnique({ where: { email: l.email }, select: { id: true } })) return refus("Un compte existe déjà avec son adresse e-mail. Demandez-lui une autre adresse.");
  const point = await geocoderAdresse(l.adresse, l.ville, l.codePostal);
  if (!point) return refus("Son adresse est introuvable : sans elle, le déplacement ne peut pas être calculé.");

  try {
    await db.$transaction(async (tx) => {
      const pris = await tx.licencie.updateMany({ where: { id: licencieId, statut: { in: ["EN_ATTENTE", "REFUSE"] } }, data: { statut: "ACTIF", valideLe: new Date(), ...point } });
      if (pris.count === 0) throw new Error("Ce dossier vient d'être traité.");
      const confie = await tx.secteur.updateMany({ where: { id: secteurId, reseau: true, licencieId: null }, data: { licencieId } });
      if (confie.count === 0) throw new Error("Ce secteur a déjà un licencié, ou n'est pas un secteur du réseau.");
      const o = await tx.operateur.create({
        data: {
          prenom: l.prenom, nom: l.nom, telephone: l.telephone, email: l.email, secteurId, sousLicence: true,
          tauxCommission: Math.round(tauxPourcent * 100) / 10000,
          adresseDomicile: `${l.adresse}, ${l.codePostal} ${l.ville}`, latitudeDomicile: point.latitude, longitudeDomicile: point.longitude,
        },
      });
      await tx.licencie.update({ where: { id: licencieId }, data: { operateurId: o.id } });
    });
  } catch (e) {
    return refus(e instanceof Error ? e.message : "Validation impossible.");
  }
  await journaliser({ acteur, action: "LICENCIE_VALIDE", entite: "Licencie", entiteId: licencieId, details: { secteurId, tauxPourcent } });
  return envoyerAcces(licencieId);
}

/** Lien à usage unique pour choisir son mot de passe. Le renvoyer périme l'ancien. */
export async function envoyerAcces(licencieId: string): Promise<Resultat<{ lien: string; envoye: boolean }>> {
  const l = await db.licencie.findUnique({ where: { id: licencieId }, include: { operateur: { include: { utilisateur: true } } } });
  if (!l?.operateur || l.statut !== "ACTIF") return refus("Validez d'abord ce licencié.");
  if (l.operateur.utilisateur) return refus("Il a déjà créé son accès.");
  const jeton = randomBytes(32).toString("base64url");
  await db.licencie.update({ where: { id: licencieId }, data: { accesJetonHash: empreinte(jeton), accesExpireLe: new Date(Date.now() + DUREE_ACCES_JOURS * 86400000) } });
  const { envoye } = await emailAccesLicencie(l, jeton);
  return { ok: true, valeur: { lien: `/licence/acces/${jeton}`, envoye } };
}

export const licencieParJeton = (jeton: string) =>
  db.licencie.findFirst({ where: { accesJetonHash: empreinte(jeton), accesExpireLe: { gt: new Date() }, statut: "ACTIF", operateurId: { not: null } } });

export async function creerAcces(jeton: string, motDePasse: string): Promise<Resultat> {
  if (motDePasse.length < 10) return refus("Le mot de passe doit faire au moins 10 caractères.");
  const l = await licencieParJeton(jeton);
  if (!l) return refus("Ce lien n'est plus valable. Demandez-en un nouveau à X Detailing.");
  const passwordHash = await hashMotDePasse(motDePasse);
  try {
    const compte = await db.$transaction(async (tx) => {
      const { count } = await tx.licencie.updateMany({ where: { id: l.id, accesJetonHash: empreinte(jeton) }, data: { accesJetonHash: null, accesExpireLe: null } });
      if (count === 0) throw new Error("Ce lien a déjà servi.");
      return tx.utilisateur.create({ data: { email: l.email, passwordHash, role: "OPERATEUR", operateurId: l.operateurId, nom: `${l.prenom} ${l.nom}` } });
    });
    await journaliser({ acteur: { sub: compte.id, email: compte.email }, action: "COMPTE_LICENCIE_CREE", entite: "Licencie", entiteId: l.id });
    return { ok: true, valeur: null };
  } catch {
    return refus("Ce lien a déjà servi, ou cette adresse a déjà un compte.");
  }
}

/** Suspendre ferme son secteur aux réservations ; ses lavages prévus restent à traiter. */
export async function changerStatutLicencie(licencieId: string, statut: "ACTIF" | "SUSPENDU" | "REFUSE", acteur: Acteur): Promise<Resultat<{ aVenir: number }>> {
  const l = await db.licencie.findUnique({ where: { id: licencieId } });
  if (!l) return refus("Licencié introuvable.");
  if (statut === "REFUSE" ? l.statut !== "EN_ATTENTE" : !l.operateurId) return refus("Action impossible à ce stade du dossier.");
  if (statut === "ACTIF" && dossierIncomplet(l).length) return refus(`Dossier incomplet : ${dossierIncomplet(l).join(", ")}.`);
  await db.$transaction([
    db.licencie.update({ where: { id: licencieId }, data: { statut } }),
    ...(l.operateurId ? [db.operateur.update({ where: { id: l.operateurId }, data: { statut: statut === "ACTIF" ? "ACTIF" : "SUSPENDU", ...(statut === "ACTIF" ? {} : { dispoAt: null }) } })] : []),
  ]);
  await journaliser({ acteur, action: `LICENCIE_${statut}`, entite: "Licencie", entiteId: licencieId });
  const aVenir = l.operateurId ? await db.rendezVous.count({ where: { operateurId: l.operateurId, statut: { notIn: ["TERMINE", "ANNULE"] } } }) : 0;
  return { ok: true, valeur: { aVenir } };
}

/** Chaque nuit : comptes Stripe relus, assurances qui expirent signalées ou sanctionnées. */
export async function veillerLicencies(maintenant = new Date()) {
  const actifs = await db.licencie.findMany({ where: { statut: "ACTIF" } });
  for (const l of actifs) {
    await sansBloquer(() => relireCompte(l.id));
    if (!l.assuranceExpireLe) continue;
    const jours = Math.ceil((l.assuranceExpireLe.getTime() - maintenant.getTime()) / 86400000);
    const expiree = jours < 0;
    if (expiree) await changerStatutLicencie(l.id, "SUSPENDU", "systeme");
    if (!expiree && jours !== 30 && jours !== 7) continue;
    const compte = l.operateurId ? await db.utilisateur.findFirst({ where: { operateurId: l.operateurId }, select: { id: true } }) : null;
    await sansBloquer(async () =>
      notifier([...(await proprietaires()), ...(compte ? [compte.id] : [])], {
        type: "ASSURANCE_LICENCIE",
        titre: expiree ? "Assurance expirée : compte suspendu" : `Assurance RC pro à renouveler sous ${jours} jours`,
        corps: "Une nouvelle attestation est à transmettre à X Detailing.",
        lien: `/back-office/reseau/licencies/${l.id}`,
      })
    );
  }
}

/* ── Communes ───────────────────────────────────────────────────────── */

export type Commune = { code: string; nom: string; codesPostaux: string[]; latitude: number; longitude: number };

/** Attribue des communes à un secteur, en refusant celles d'un autre. */
export async function enregistrerCommunes(secteurId: string, codes: string[], acteur: Acteur): Promise<Resultat<{ nb: number }>> {
  const secteur = await db.secteur.findUnique({ where: { id: secteurId } });
  if (!secteur) return refus("Secteur introuvable.");
  const voulus = [...new Set(codes)].filter((c) => /^[0-9AB]{5}$/.test(c)).slice(0, 900);
  const ailleurs = await db.secteurCommune.findMany({ where: { codeInsee: { in: voulus }, secteurId: { not: secteurId } }, include: { secteur: { select: { nom: true } } } });
  if (ailleurs.length) return refus(`${ailleurs[0].nom} est déjà dans le secteur ${ailleurs[0].secteur.nom}.`);

  const connues = new Map((await db.secteurCommune.findMany({ where: { secteurId } })).map((c) => [c.codeInsee, c]));
  const nouvelles: Commune[] = [];
  const parDepartement = Map.groupBy(voulus.filter((c) => !connues.has(c)), departementDe);
  for (const [departement, liste] of parDepartement) {
    const communes = await communesDuDepartement(departement);
    if (!communes) return refus("La liste officielle des communes ne répond pas. Réessayez dans un instant.");
    for (const code of liste) {
      const c = communes.find((x) => x.code === code);
      if (!c) return refus(`Commune ${code} inconnue.`);
      nouvelles.push(c);
    }
  }
  if (secteur.reseau) {
    const maison = await terrainMaison();
    for (const c of nouvelles) {
      const s = maison.find((m) => haversineKm(m.latitude, m.longitude, c.latitude, c.longitude) <= m.rayonKm);
      if (s) return refus(`${c.nom} est dans le secteur ${s.nom}, servi par X Detailing.`);
    }
  }
  try {
    await db.$transaction([
      db.secteurCommune.deleteMany({ where: { secteurId, codeInsee: { notIn: voulus } } }),
      db.secteurCommune.createMany({ data: nouvelles.map((c) => ({ codeInsee: c.code, nom: c.nom, codesPostaux: c.codesPostaux, latitude: c.latitude, longitude: c.longitude, secteurId })) }),
    ]);
  } catch {
    return refus("Une de ces communes vient d'être prise par un autre secteur.");
  }
  await journaliser({ acteur, action: "SECTEUR_COMMUNES", entite: "Secteur", entiteId: secteurId, details: { nb: voulus.length } });
  return { ok: true, valeur: { nb: voulus.length } };
}

export const departementDe = (insee: string) => (/^97/.test(insee) ? insee.slice(0, 3) : insee.slice(0, 2));

type CommuneBrute = { code: string; nom: string; codesPostaux?: string[]; centre?: { coordinates: [number, number] } };
export async function communesDuDepartement(departement: string): Promise<Commune[] | null> {
  try {
    const res = await fetch(`https://geo.api.gouv.fr/departements/${encodeURIComponent(departement)}/communes?fields=code,nom,codesPostaux,centre`, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    return ((await res.json()) as CommuneBrute[]).flatMap((c) =>
      c.centre ? [{ code: c.code, nom: c.nom, codesPostaux: c.codesPostaux ?? [], longitude: c.centre.coordinates[0], latitude: c.centre.coordinates[1] }] : []
    );
  } catch {
    return null;
  }
}
