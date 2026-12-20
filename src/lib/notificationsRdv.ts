/**
 * Qui prévenir, et quoi dire, à chaque moment d'un rendez-vous.
 *
 * Ces messages s'ajoutent aux SMS et aux e-mails, sans les remplacer : tout le
 * monde n'a pas l'application. Aucun n'est publicitaire, et le texte tient
 * compte de ce qu'il s'affiche sur un écran verrouillé : ni adresse complète,
 * ni téléphone, ni chiffre d'affaires pour l'opérateur.
 *
 * Rien ne lève d'erreur : prévenir ne doit pas faire échouer l'action.
 */
import { db } from "@/lib/db";
import { haversineKm } from "@/lib/geo";
import { libelleDateHeure } from "@/lib/heure";
import { notifier, notifierEntreprise, type Notification } from "@/lib/notificationsPro";
import { titrePrestation } from "@/lib/prestationsPubliques";
import type { Devis, RendezVous } from "@/lib/types";

export const euros = (n: number) => n.toLocaleString("fr-FR", { style: "currency", currency: "EUR" });

export async function sansBloquer(action: () => Promise<unknown>) {
  try {
    await action();
  } catch (e) {
    console.error("Notification non envoyée", e);
  }
}

/** Les comptes de particuliers qui voient ce lavage (même règle que leur espace). */
async function comptesDuClient(rdv: RendezVous) {
  if (rdv.entrepriseId) return [];
  const client = await db.client.findUnique({ where: { id: rdv.clientId }, select: { email: true } });
  const email = client?.email?.trim().toLowerCase();
  const comptes = await db.utilisateur.findMany({
    where: {
      role: "CLIENT",
      actif: true,
      OR: [{ clientId: rdv.clientId }, ...(rdv.reserveParId ? [{ id: rdv.reserveParId }] : []), ...(email ? [{ email }] : [])],
    },
    select: { id: true },
  });
  return comptes.map((c) => c.id);
}

export const contexte = (rdv: RendezVous) =>
  db.rendezVous.findUniqueOrThrow({
    where: { id: rdv.id },
    select: {
      pack: { select: { id: true, nom: true } },
      client: { select: { prenom: true, nom: true } },
      entreprise: { select: { raisonSociale: true } },
      adresse: { select: { ville: true } },
      operateur: { select: { prenom: true } },
    },
  });

export type MomentClient = "DEMANDE" | "SANS_REPONSE" | "CONFIRME" | "RAPPEL" | "ATTRIBUE" | "DEPLACE" | "ANNULE" | "EN_ROUTE" | "PROCHE" | "ARRIVE" | "PRET" | "SOLDE" | "TERMINE";

/** Le particulier, à chaque étape de son lavage. `montant` : le solde restant. */
export const prevenirClientRdv = (rdv: RendezVous, moment: MomentClient, montant = 0) =>
  sansBloquer(async () => {
    const quand = libelleDateHeure(rdv.dateHeure);
    if (rdv.entrepriseId) {
      // Une société a déjà ses propres messages ; il lui manquait ces deux-là.
      if (moment === "DEPLACE" || moment === "ANNULE") {
        await notifierEntreprise(rdv.entrepriseId, "planning", {
          type: `RDV_${moment}`,
          titre: moment === "DEPLACE" ? "Rendez-vous déplacé" : "Rendez-vous annulé",
          corps: moment === "DEPLACE" ? `Nouvelle date : ${quand}.` : `Celui du ${quand} n'aura pas lieu.`,
          lien: `/espace-pro/rendez-vous/${rdv.id}`,
        });
      }
      return;
    }
    const comptes = await comptesDuClient(rdv);
    if (comptes.length === 0) return;
    const c = await contexte(rdv);
    const qui = c.operateur?.prenom ?? "Votre opérateur";
    const prestation = titrePrestation(c.pack.id, c.pack.nom).trim();
    const textes: Record<MomentClient, [string, string]> = {
      DEMANDE: ["Votre demande est envoyée", `${prestation}, ${quand}. On vous prévient dès qu'un laveur accepte.`],
      SANS_REPONSE: ["Personne n'était disponible", `Votre demande du ${quand} est annulée. Rien n'est débité.`],
      CONFIRME: ["C'est réservé", `${prestation}, ${quand}.`],
      RAPPEL: ["C'est demain", `${prestation}, ${quand}. Laissez l'accès libre autour de la voiture.`],
      ATTRIBUE: [`${qui} s'occupe de votre voiture`, `${prestation}, ${quand}.`],
      DEPLACE: ["Votre rendez-vous est déplacé", `Nouvelle date : ${quand}.`],
      ANNULE: ["Votre rendez-vous est annulé", `Celui du ${quand} n'aura pas lieu.`],
      EN_ROUTE: [`${qui} est en route`, "Suivez son arrivée en direct sur la carte."],
      PROCHE: [`${qui} arrive dans un instant`, "Préparez vos clés."],
      ARRIVE: [`${qui} est sur place`, "Le tour de la voiture commence."],
      PRET: ["Votre voiture est prête", "Venez découvrir le résultat."],
      SOLDE: ["Il reste le solde à régler", `${euros(montant)}, par carte dans l'application ou sur place.`],
      TERMINE: ["Merci pour votre confiance", "Votre facture et vos photos sont dans l'application."],
    };
    const [titre, corps] = textes[moment];
    const direct = ["EN_ROUTE", "PROCHE", "ARRIVE", "PRET", "SOLDE"].includes(moment);
    await notifier(comptes, { type: `LAVAGE_${moment}`, titre, corps, lien: `/client/${direct ? "suivi" : "lavage"}/${rdv.id}` });
  });

/** Un mot de l'opérateur, pendant la prestation. */
export const transmettreMessage = (rdv: RendezVous, texte: string) =>
  sansBloquer(async () => {
    const comptes = await comptesDuClient(rdv);
    if (comptes.length === 0) return;
    const { operateur } = await contexte(rdv);
    await notifier(comptes, { type: "LAVAGE_MESSAGE", titre: operateur?.prenom ?? "Votre opérateur", corps: texte, lien: `/client/suivi/${rdv.id}` });
  });

/** À cette distance, en ville, il reste quelques minutes : le temps de descendre. */
const PROCHE_KM = 0.8;
/** Une seule fois par lavage : la notification enregistrée fait foi. */
export const signalerApproche = (rdv: RendezVous, latitude: number, longitude: number) =>
  sansBloquer(async () => {
    const lieu = await db.adresse.findUnique({ where: { id: rdv.adresseId }, select: { latitude: true, longitude: true } });
    if (lieu?.latitude == null || lieu.longitude == null) return;
    if (haversineKm(latitude, longitude, lieu.latitude, lieu.longitude) > PROCHE_KM) return;
    const deja = await db.notificationPro.count({
      where: { type: "LAVAGE_PROCHE", lien: `/client/suivi/${rdv.id}`, createdAt: { gte: rdv.routeDemarreeAt ?? new Date(0) } },
    });
    if (!deja) await prevenirClientRdv(rdv, "PROCHE");
  });

export type MomentOperateur = "ATTRIBUE" | "RETIRE" | "DEPLACE" | "ANNULE" | "SOLDE_PAYE";

/**
 * L'opérateur concerné. `sauf` : le compte qui vient d'agir, qui n'a pas à
 * s'apprendre ce qu'il a fait.
 */
export const prevenirOperateurRdv = (rdv: RendezVous, moment: MomentOperateur, { operateurId = rdv.operateurId, sauf }: { operateurId?: string | null; sauf?: string | null } = {}) =>
  sansBloquer(async () => {
    if (!operateurId) return;
    const compte = await db.utilisateur.findFirst({ where: { operateurId, actif: true }, select: { id: true } });
    if (!compte || compte.id === sauf) return;
    const c = await contexte(rdv);
    const quand = libelleDateHeure(rdv.dateHeure);
    const qui = c.entreprise?.raisonSociale ?? `${c.client.prenom} ${c.client.nom}`.trim();
    const textes: Record<MomentOperateur, [string, string]> = {
      ATTRIBUE: ["Nouveau rendez-vous", `${quand} · ${qui}, ${c.adresse.ville} · ${c.pack.nom.trim()}`],
      RETIRE: ["Rendez-vous confié à un collègue", `${quand} · ${qui}`],
      DEPLACE: ["Rendez-vous déplacé", `${qui} : ${quand}`],
      ANNULE: ["Rendez-vous annulé", `${quand} · ${qui}`],
      SOLDE_PAYE: ["Solde payé par carte", `${qui} a réglé. Rien à encaisser.`],
    };
    const [titre, corps] = textes[moment];
    await notifier([compte.id], { type: `MISSION_${moment}`, titre, corps, lien: moment === "RETIRE" ? "/operateur" : `/operateur/rendez-vous/${rdv.id}` });
  });

export async function direction(sauf?: string | null) {
  const comptes = await db.utilisateur.findMany({
    where: { actif: true, role: { in: ["OWNER", "RESPONSABLE"] } },
    select: { id: true, operateurId: true },
  });
  // Un directeur qui prend lui-même la prestation est prévenu comme opérateur.
  return comptes.filter((u) => !sauf || u.operateurId !== sauf).map((u) => u.id);
}

export const prevenirDirection = (notification: Notification) => sansBloquer(async () => notifier(await direction(), notification));

/**
 * Réservation prise sur le site ou dans l'application : l'opérateur, puis la
 * direction. `alertes` : les comptes à qui le lavage vient d'être proposé.
 */
export const annoncerReservation = (rdv: RendezVous, alertes: string[] = []) =>
  sansBloquer(async () => {
    await prevenirOperateurRdv(rdv, "ATTRIBUE");
    const c = await contexte(rdv);
    await notifier((await direction(rdv.operateurId)).filter((id) => !alertes.includes(id)), {
      type: "RDV_EN_LIGNE",
      titre: "Nouvelle réservation",
      corps: `${c.client.prenom} ${c.client.nom} · ${libelleDateHeure(rdv.dateHeure)} · ${c.adresse.ville}${rdv.operateurId ? "" : alertes.length ? " · proposé aux laveurs" : " · à attribuer"}`,
      lien: `/back-office/rendez-vous/${rdv.id}`,
    });
  });

export const annoncerDevis = (devis: Devis, payee: boolean) =>
  prevenirDirection({
    type: payee ? "DEVIS_PAYE" : "DEVIS_ACCEPTE",
    titre: payee ? "Acompte de devis payé" : "Devis accepté",
    corps: payee ? `${euros(devis.acompte)} reçus : le rendez-vous est à fixer.` : `Total : ${euros(devis.prixTotal)}.`,
    lien: `/back-office/devis/${devis.id}`,
  });

/** La veille au soir : combien de rendez-vous, et à quelle heure commence la journée. */
export async function annoncerTournees(debut: Date, fin: Date) {
  const rdvs = await db.rendezVous.findMany({
    where: { dateHeure: { gte: debut, lt: fin }, statut: { in: ["EN_ATTENTE", "CONFIRME"] }, operateurId: { not: null } },
    orderBy: { dateHeure: "asc" },
    select: { dateHeure: true, operateur: { select: { utilisateur: { select: { id: true, actif: true } } } } },
  });
  const parCompte = new Map<string, Date[]>();
  for (const r of rdvs) {
    const compte = r.operateur?.utilisateur;
    if (compte?.actif) parCompte.set(compte.id, [...(parCompte.get(compte.id) ?? []), r.dateHeure]);
  }
  for (const [id, dates] of parCompte) {
    await sansBloquer(() =>
      notifier([id], {
        type: "TOURNEE_DEMAIN",
        titre: dates.length > 1 ? `${dates.length} rendez-vous demain` : "Un rendez-vous demain",
        corps: `${dates.length > 1 ? "Le premier : " : ""}${libelleDateHeure(dates[0])}.`,
        lien: "/operateur",
      })
    );
  }
}
