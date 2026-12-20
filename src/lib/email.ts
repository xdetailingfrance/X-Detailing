import { journaliser } from "@/lib/audit";
import { db, historiserRdv } from "@/lib/db";
import { dureeLisible, formatParis } from "@/lib/heure";
import { titrePrestation } from "@/lib/prestationsPubliques";
import { ENTREPRISE, MENTIONS_PRO } from "@/lib/entreprise";
import { factureDemo } from "@/lib/factureDemo";
import { creneauxDisponibles } from "@/lib/disponibilites";
import { heureParis, jourParis } from "@/lib/heure";
import type { Devis, RendezVous } from "@/lib/types";
import { libelleDuree, libellePassages, TAUX_TVA_DEVIS, totauxDevis, type LigneDevis } from "@/lib/devisSociete";

/**
 * E-mails transactionnels via Brevo.
 *
 * Même discipline que les SMS : envoi réel quand BREVO_API_KEY et
 * BREVO_EMAIL_SENDER sont définis, sinon rien n'est envoyé — et dans les deux
 * cas l'action est consignée au journal d'audit avec son issue. Un e-mail
 * qu'on croit parti et qui ne l'est pas coûte un devis.
 *
 * L'expéditeur doit être une adresse vérifiée dans Brevo : une adresse non
 * vérifiée fait refuser l'envoi, et la raison apparaît alors dans le journal.
 */

const NOM_EXPEDITEUR = "X Detailing";

function configuration() {
  const cle = process.env.BREVO_API_KEY?.trim();
  const expediteur = process.env.BREVO_EMAIL_SENDER?.trim();
  if (!cle || !expediteur) return null;
  return { cle, expediteur };
}

/**
 * Ce qui manque exactement, ou null si tout est là.
 *
 * Un message qui dit « BREVO_API_KEY ou BREVO_EMAIL_SENDER absente » oblige
 * à chercher laquelle des deux — et à soupçonner la mauvaise quand les SMS,
 * eux, fonctionnent avec la même clé. On nomme la variable fautive, et on
 * distingue l'absente de la vide : une variable présente mais vide
 * ressemble, dans l'interface de Vercel, à une variable correctement
 * renseignée. Aucune valeur n'est divulguée.
 */
export function diagnosticEmail(): string | null {
  const manquantes: string[] = [];
  for (const nom of ["BREVO_API_KEY", "BREVO_EMAIL_SENDER"] as const) {
    const brute = process.env[nom];
    if (brute === undefined) manquantes.push(`${nom} n'est pas définie`);
    else if (brute.trim() === "") manquantes.push(`${nom} est définie mais vide`);
  }
  return manquantes.length > 0 ? manquantes.join(" ; ") : null;
}

export function emailsReelsActifs() {
  return configuration() !== null;
}

/** Adresse publique du site, pour les liens contenus dans les messages. */
export function origineSite() {
  const configuree = process.env.NEXT_PUBLIC_SITE_URL ?? process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (!configuree) return "https://www.xdetailing.fr";
  return configuree.startsWith("http") ? configuree.replace(/\/$/, "") : `https://${configuree}`;
}

export type ResultatEmail = { envoye: boolean; erreur?: string };

export async function envoyerEmail(params: {
  destinataire: string;
  nom?: string | null;
  sujet: string;
  html: string;
  action: string;
  entite: string;
  entiteId: string;
  rendezVous?: Pick<RendezVous, "id" | "historique"> | null;
  /**
   * Fichiers joints, encodés par Brevo depuis leur contenu binaire.
   *
   * Plus aucun message n'en utilise : la facture en pièce jointe partait en
   * indésirables. Le paramètre reste pour pouvoir y revenir si le diagnostic
   * se révélait faux — mais ce chemin n'est plus exercé.
   */
  pieces?: { nom: string; contenu: Uint8Array }[];
}): Promise<ResultatEmail> {
  const config = configuration();
  let envoye = false;
  let erreur: string | undefined;

  if (!config) {
    erreur = diagnosticEmail() ?? "configuration d'envoi incomplète";
  } else {
    try {
      const res = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: { "api-key": config.cle, "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          sender: { email: config.expediteur, name: NOM_EXPEDITEUR },
          // L'expéditeur technique est l'adresse vérifiée chez Brevo, qui
          // n'est pas forcément relevée. Sans replyTo, une réponse de client
          // — « je serai en retard », « changez l'adresse » — part vers une
          // boîte que personne n'ouvre. Elle est redirigée vers l'adresse de
          // contact publiée sur le site et les factures.
          ...(ENTREPRISE.email
            ? { replyTo: { email: ENTREPRISE.email, name: NOM_EXPEDITEUR } }
            : {}),
          to: [{ email: params.destinataire, name: params.nom ?? undefined }],
          subject: params.sujet,
          htmlContent: params.html,
          ...(params.pieces?.length
            ? {
                attachment: params.pieces.map((p) => ({
                  name: p.nom,
                  content: Buffer.from(p.contenu).toString("base64"),
                })),
              }
            : {}),
        }),
      });
      if (!res.ok) {
        const detail = await res.json().catch(() => null);
        throw new Error(detail?.message ?? `Brevo a répondu ${res.status}`);
      }
      envoye = true;
    } catch (e) {
      erreur = e instanceof Error ? e.message : String(e);
    }
  }

  await journaliser({
    acteur: "systeme",
    action: envoye ? params.action : `${params.action}_ECHEC`,
    entite: params.entite,
    entiteId: params.entiteId,
    details: { destinataire: params.destinataire, sujet: params.sujet, ...(erreur ? { erreur } : {}) },
  });

  if (params.rendezVous) {
    await historiserRdv(
      params.rendezVous,
      envoye
        ? `E-mail envoyé à ${params.destinataire} : « ${params.sujet} »`
        : `E-mail NON envoyé à ${params.destinataire} (${erreur}) : « ${params.sujet} »`,
    );
  }

  return { envoye, erreur };
}

/* ── Mise en page commune ──────────────────────────────────────────────── */

const euros = (montant: number) =>
  montant.toLocaleString("fr-FR", { style: "currency", currency: "EUR" });

// Le déplacement est compris dans le total : il apparaît en ligne séparée
// pour que le client reconnaisse le montant qu'on lui a annoncé, au lieu de
// chercher d'où sort la différence.
const ligneDeplacement = (rdv: Pick<RendezVous, "fraisDeplacement" | "distanceKm">) =>
  Number(rdv.fraisDeplacement) > 0
    ? `<tr><td style="padding:4px 16px 4px 0;color:#6b6b78">Dont déplacement</td><td>${euros(Number(rdv.fraisDeplacement))}${
        rdv.distanceKm != null ? ` (${Math.round(rdv.distanceKm)} km)` : ""
      }</td></tr>`
    : "";

/**
 * Gabarit unique, en tableaux et styles en ligne : les clients de messagerie
 * ignorent les feuilles de style externes et une bonne part du CSS moderne.
 */
function gabarit(titre: string, corps: string, bouton?: { libelle: string; href: string }) {
  return `<!doctype html><html lang="fr"><body style="margin:0;padding:24px;background:#f4f4f6;font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#0c0c11">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
<table role="presentation" width="100%" style="max-width:560px;background:#ffffff;border-radius:12px;padding:32px" cellpadding="0" cellspacing="0">
<tr><td style="font-size:13px;letter-spacing:.14em;text-transform:uppercase;color:#6425e0;font-weight:600">X Detailing</td></tr>
<tr><td style="padding-top:12px;font-size:22px;font-weight:600;line-height:1.3">${titre}</td></tr>
<tr><td style="padding-top:16px;font-size:15px;line-height:1.6;color:#44444f">${corps}</td></tr>
${
  bouton
    ? `<tr><td style="padding-top:24px"><a href="${bouton.href}" style="display:inline-block;background:#7b3cff;color:#ffffff;text-decoration:none;padding:14px 28px;border-radius:999px;font-weight:600;font-size:15px">${bouton.libelle}</a></td></tr>`
    : ""
}
<tr><td style="padding-top:28px;border-top:1px solid #e8e8ee;margin-top:24px;font-size:12px;color:#6b6b78">
X Detailing — lavage automobile à domicile, Bordeaux et alentours.
</td></tr>
</table></td></tr></table></body></html>`;
}

/* ── Les trois messages ────────────────────────────────────────────────── */

async function contexte(rdv: RendezVous) {
  const [client, adresse, pack, operateur] = await Promise.all([
    db.client.findUnique({ where: { id: rdv.clientId } }),
    db.adresse.findUnique({ where: { id: rdv.adresseId } }),
    db.pack.findUnique({ where: { id: rdv.packId } }),
    rdv.operateurId ? db.operateur.findUnique({ where: { id: rdv.operateurId } }) : Promise.resolve(null),
  ]);
  return { client, adresse, pack, operateur };
}

const quand = (date: Date) => formatParis(date, { dateStyle: "full", timeStyle: "short" });

/**
 * Avis de réservation adressé à l'entreprise elle-même.
 *
 * Rien n'écrivait jamais à l'adresse de contact publiée sur le site :
 * l'opérateur recevait sa mission, le client sa confirmation, et la boîte
 * contact@ restait muette. Ce message est le seul qui dise « quelqu'un vient
 * de réserver », avec de quoi rappeler sans ouvrir le back-office.
 *
 * Il n'est envoyé que pour les réservations prises depuis le site : un
 * rendez-vous créé au back-office n'a pas à être annoncé à celui qui vient
 * de le saisir.
 */
export async function emailNouvelleReservation(rdv: RendezVous) {
  if (!ENTREPRISE.email) return { envoye: false, erreur: "aucune adresse de contact configurée" };
  const { client, adresse, pack, operateur } = await contexte(rdv);

  const prestation = pack ? titrePrestation(pack.id, pack.nom) : "prestation";
  const acompte =
    rdv.acompteStatut === "PAYE"
      ? `${euros(rdv.acompte)} — <strong style="color:#1a7f4b">payé</strong>`
      : rdv.acompteStatut === "AUTORISE"
        ? `${euros(rdv.acompte)} — <strong style="color:#b4541a">bloqué, débité à l'acceptation</strong>`
        : `${euros(rdv.acompte)} — <strong style="color:#b4541a">${rdv.acompteStatut === "EN_ATTENTE_PAIEMENT" ? "en attente de paiement" : "non réglé"}</strong>`;

  const ligne = (etiquette: string, valeur: string) =>
    `<tr><td style="padding:4px 16px 4px 0;color:#6b6b78;white-space:nowrap">${etiquette}</td><td>${valeur}</td></tr>`;

  const corps = `
    <p>Une réservation vient d'être prise sur le site.</p>
    <table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:16px;font-size:15px">
      ${ligne("Client", `<strong>${client?.prenom ?? ""} ${client?.nom ?? ""}</strong>`)}
      ${client?.telephone ? ligne("Téléphone", `<a href="tel:${client.telephone}" style="color:#6425e0">${client.telephone}</a>`) : ""}
      ${client?.email ? ligne("E-mail", `<a href="mailto:${client.email}" style="color:#6425e0">${client.email}</a>`) : ""}
      ${ligne("Prestation", prestation)}
      ${ligne("Date", `<strong>${quand(rdv.dateHeure)}</strong>`)}
      ${ligne("Adresse", `${adresse?.adresse ?? ""}, ${adresse?.ville ?? ""}`)}
      ${ligne("Total", euros(rdv.prixTotal))}
      ${ligneDeplacement(rdv)}
      ${ligne("Acompte", acompte)}
      ${ligne("Opérateur", operateur ? operateur.prenom : "<em>non attribué</em>")}
      ${rdv.acompteStatut === "AUTORISE" && rdv.reponseAvant ? ligne("À accepter avant", `<strong>${quand(rdv.reponseAvant)}</strong>`) : ""}
    </table>`;

  return envoyerEmail({
    destinataire: ENTREPRISE.email,
    nom: NOM_EXPEDITEUR,
    sujet: `Nouvelle réservation — ${quand(rdv.dateHeure)}`,
    html: gabarit("Nouvelle réservation", corps, {
      libelle: "Ouvrir le rendez-vous",
      href: `${origineSite()}/back-office/rendez-vous/${rdv.id}`,
    }),
    action: "EMAIL_AVIS_RESERVATION",
    entite: "RendezVous",
    entiteId: rdv.id,
    rendezVous: rdv,
  });
}

/* ── Devis : ce que l'entreprise doit savoir ───────────────────────────── */

/** Lignes communes aux deux avis de devis. */
function ficheDevis(devis: Devis, creneau: string) {
  const ligne = (etiquette: string, valeur: string) =>
    `<tr><td style="padding:4px 16px 4px 0;color:#6b6b78;white-space:nowrap">${etiquette}</td><td>${valeur}</td></tr>`;
  return `
    <table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:16px;font-size:15px">
      ${ligne("Client", `<strong>${devis.nomClient}</strong>`)}
      ${devis.raisonSociale ? ligne("Société", devis.raisonSociale) : ""}
      ${ligne("Téléphone", `<a href="tel:${devis.telephoneClient}" style="color:#6425e0">${devis.telephoneClient}</a>`)}
      ${devis.emailClient ? ligne("E-mail", `<a href="mailto:${devis.emailClient}" style="color:#6425e0">${devis.emailClient}</a>`) : ""}
      ${ligne("Lieu", `${devis.adresse}, ${devis.ville}`)}
      ${devis.lignes ? ligne("Durée", libelleDuree(devis.dureeMois)) : ligne("Véhicule", `${devis.vehiculeDescription || "—"} (${devis.categorieVehicule})`)}
      ${ligne(devis.lignes ? "Total TTC" : "Total", euros(devis.prixTotal))}
      ${ligne("Acompte", devis.avecAcompte ? euros(devis.acompte) : "<em>sans acompte</em>")}
      ${ligne("Créneau proposé", creneau)}
    </table>`;
}

/**
 * Le client vient d'accepter son devis.
 *
 * Rien ne le disait : l'acceptation se lisait dans le journal d'audit, ou
 * en rouvrant le devis par hasard.
 */
export async function emailDevisAccepte(devis: Devis) {
  if (!ENTREPRISE.email) return { envoye: false, erreur: "aucune adresse de contact configurée" };

  const creneau = devis.dateHeureSouhaitee ? quand(devis.dateHeureSouhaitee) : "<em>aucun</em>";
  const suite = devis.lignes
    ? "Reste à créer le contrat de la société dans les Espaces Pro."
    : devis.avecAcompte
    ? "Reste l'acompte à régler : le client en a le lien sur sa page de devis."
    : "Ce devis est sans acompte : le rendez-vous peut être créé dès maintenant.";

  return envoyerEmail({
    destinataire: ENTREPRISE.email,
    nom: NOM_EXPEDITEUR,
    sujet: `Devis accepté — ${devis.nomClient}`,
    html: gabarit(
      "Devis accepté",
      `<p>${devis.nomClient} vient d'accepter son devis.</p>${ficheDevis(devis, creneau)}<p style="margin-top:20px">${suite}</p>`,
      { libelle: "Ouvrir le devis", href: `${origineSite()}/back-office/devis/${devis.id}` }
    ),
    action: "EMAIL_DEVIS_ACCEPTE",
    entite: "Devis",
    entiteId: devis.id,
  });
}

/**
 * L'acompte du devis est encaissé : c'est le moment où il devient un
 * chantier, et celui où une action est attendue — créer le rendez-vous.
 *
 * Le créneau du devis n'ayant jamais été réservé, sa disponibilité est
 * relue ici : annoncer « plus que ça à faire » alors que l'heure est partie
 * ferait perdre le temps qu'on cherche à gagner.
 */
export async function emailAcompteDevisPaye(devis: Devis) {
  if (!ENTREPRISE.email) return { envoye: false, erreur: "aucune adresse de contact configurée" };

  let creneau = "<em>aucun</em>";
  let alerte = "";
  if (devis.dateHeureSouhaitee) {
    creneau = quand(devis.dateHeureSouhaitee);
    const pack = devis.packId ? await db.pack.findUnique({ where: { id: devis.packId } }) : null;
    if (pack) {
      const libres = await creneauxDisponibles(jourParis(devis.dateHeureSouhaitee), pack.dureeMinMinutes);
      if (!libres.includes(heureParis(devis.dateHeureSouhaitee))) {
        creneau += ' — <strong style="color:#b4541a">ce créneau n\'est plus libre</strong>';
        alerte =
          "<p style=\"margin-top:16px\">Le créneau annoncé au client a été pris entre-temps. Rappelez-le pour convenir d'une autre heure.</p>";
      }
    }
  }

  return envoyerEmail({
    destinataire: ENTREPRISE.email,
    nom: NOM_EXPEDITEUR,
    sujet: `Acompte reçu — ${devis.nomClient}`,
    html: gabarit(
      "Acompte encaissé",
      `<p>L'acompte de ${euros(devis.acompte)} est réglé. Le rendez-vous reste à créer.</p>${ficheDevis(devis, creneau)}${alerte}`,
      { libelle: "Créer le rendez-vous", href: `${origineSite()}/back-office/devis/${devis.id}` }
    ),
    action: "EMAIL_ACOMPTE_DEVIS_PAYE",
    entite: "Devis",
    entiteId: devis.id,
  });
}

/** La demande est partie, l'acompte n'est que bloqué. */
export async function emailDemandeRecue(rdv: RendezVous) {
  const { client, pack } = await contexte(rdv);
  if (!client?.email) return { envoye: false, erreur: "client sans adresse e-mail" };
  const corps = `
    <p>Bonjour ${client.prenom},</p>
    <p>Votre demande est envoyée à nos laveurs : <strong>${pack ? titrePrestation(pack.id, pack.nom).trim() : "votre lavage"}</strong>, ${quand(rdv.dateHeure)}.</p>
    <p>L'acompte de ${euros(rdv.acompte)} est <strong>bloqué sur votre carte, pas débité</strong>. Il ne le sera que si un laveur accepte.</p>
    ${rdv.reponseAvant ? `<p>Vous aurez une réponse au plus tard ${quand(rdv.reponseAvant)}. Sans réponse, le blocage est levé et vous ne payez rien.</p>` : ""}`;
  return envoyerEmail({
    destinataire: client.email,
    nom: `${client.prenom} ${client.nom}`,
    sujet: "Votre demande est envoyée — X Detailing",
    html: gabarit("Demande envoyée", corps),
    action: "EMAIL_DEMANDE_RECUE",
    entite: "RendezVous",
    entiteId: rdv.id,
    rendezVous: rdv,
  });
}

/** Personne n'a accepté à temps. */
export async function emailDemandeSansReponse(rdv: RendezVous) {
  const { client } = await contexte(rdv);
  if (!client?.email) return { envoye: false, erreur: "client sans adresse e-mail" };
  const corps = `
    <p>Bonjour ${client.prenom},</p>
    <p>Aucun laveur n'était disponible ${quand(rdv.dateHeure)}. Votre demande est annulée, et nous en sommes désolés.</p>
    <p><strong>Rien n'est débité.</strong> Le blocage de ${euros(rdv.acompte)} est levé ; selon votre banque, il disparaît de votre compte sous quelques jours.</p>
    <p>Vous pouvez choisir un autre créneau quand vous voulez.</p>`;
  return envoyerEmail({
    destinataire: client.email,
    nom: `${client.prenom} ${client.nom}`,
    sujet: "Aucun laveur disponible, rien n'est débité — X Detailing",
    html: gabarit("Votre demande est annulée", corps, { libelle: "Choisir un autre créneau", href: origineSite() }),
    action: "EMAIL_DEMANDE_SANS_REPONSE",
    entite: "RendezVous",
    entiteId: rdv.id,
    rendezVous: rdv,
  });
}

/** Confirmation de réservation, envoyée au client dès le rendez-vous acquis. */
export async function emailConfirmationReservation(rdv: RendezVous) {
  const { client, adresse, pack } = await contexte(rdv);
  if (!client?.email) return { envoye: false, erreur: "client sans adresse e-mail" };

  const prestation = pack ? titrePrestation(pack.id, pack.nom) : "votre prestation";
  const corps = `
    <p>Bonjour ${client.prenom},</p>
    <p>Votre rendez-vous est enregistré.</p>
    <table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:16px;font-size:15px">
      <tr><td style="padding:4px 16px 4px 0;color:#6b6b78">Prestation</td><td><strong>${prestation}</strong></td></tr>
      <tr><td style="padding:4px 16px 4px 0;color:#6b6b78">Date</td><td><strong>${quand(rdv.dateHeure)}</strong></td></tr>
      <tr><td style="padding:4px 16px 4px 0;color:#6b6b78">Adresse</td><td>${adresse?.adresse ?? ""}, ${adresse?.ville ?? ""}</td></tr>
      <tr><td style="padding:4px 16px 4px 0;color:#6b6b78">Total</td><td>${euros(rdv.prixTotal)}</td></tr>
      ${ligneDeplacement(rdv)}
      <tr><td style="padding:4px 16px 4px 0;color:#6b6b78">Acompte</td><td>${euros(rdv.acompte)}</td></tr>
    </table>
    <p style="margin-top:20px">Le jour venu, vous pourrez suivre l'arrivée de votre opérateur depuis le lien ci-dessous.</p>`;

  return envoyerEmail({
    destinataire: client.email,
    nom: `${client.prenom} ${client.nom}`,
    sujet: `Votre rendez-vous X Detailing — ${quand(rdv.dateHeure)}`,
    html: gabarit("Rendez-vous confirmé", corps, {
      libelle: "Suivre ma prestation",
      href: `${origineSite()}/suivi/${rdv.suiviToken}`,
    }),
    action: "EMAIL_CONFIRMATION_RDV",
    entite: "RendezVous",
    entiteId: rdv.id,
    rendezVous: rdv,
  });
}

/** Les lignes libres d'un devis de société, puis son total hors taxes. */
function lignesDevisSociete(lignes: LigneDevis[], dureeMois: number | null) {
  const rangee = (nom: string, valeur: string) =>
    `<tr><td style="padding:4px 16px 4px 0;color:#6b6b78">${nom}</td><td>${valeur}</td></tr>`;
  const texte = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const { ht, tva } = totauxDevis(lignes, dureeMois);
  return [
    ...lignes.map((l) => rangee(texte(l.libelle), `${libellePassages(l)} · ${euros(l.prixHt)} HT${l.rythme === "MOIS" ? " par mois" : ""}`)),
    rangee("Total HT", euros(ht)),
    rangee(`TVA ${Math.round(TAUX_TVA_DEVIS * 100)} %`, euros(tva)),
  ].join("");
}

/** Devis envoyé au prospect, avec son lien d'acceptation. */
export async function emailDevis(devis: Devis) {
  if (!devis.emailClient) return { envoye: false, erreur: "devis sans adresse e-mail" };

  const corps = `
    <p>Bonjour ${devis.nomClient},</p>
    <p>Voici votre devis pour ${devis.lignes ? `l'entretien de vos véhicules${devis.dureeMois ? `, sur ${libelleDuree(devis.dureeMois)}` : ""}` : "le nettoyage de votre véhicule"}.</p>
    <table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:16px;font-size:15px">
      ${
        devis.numeroDevis
          ? `<tr><td style="padding:4px 16px 4px 0;color:#6b6b78">Devis n°</td><td><strong>${devis.numeroDevis}</strong></td></tr>`
          : ""
      }
      ${devis.lignes ? lignesDevisSociete(devis.lignes, devis.dureeMois) : `<tr><td style="padding:4px 16px 4px 0;color:#6b6b78">Véhicule</td><td>${devis.vehiculeDescription || "—"}</td></tr>`}
      <tr><td style="padding:4px 16px 4px 0;color:#6b6b78">Lieu</td><td>${devis.adresse}, ${devis.ville}</td></tr>
      ${
        // Le créneau proposé n'est pas réservé : le dire, sinon le client
        // croit son heure acquise et la découvre prise en acceptant.
        devis.dateHeureSouhaitee
          ? `<tr><td style="padding:4px 16px 4px 0;color:#6b6b78">Créneau proposé</td><td><strong>${quand(
              devis.dateHeureSouhaitee
            )}</strong><br><span style="color:#6b6b78;font-size:13px">Sous réserve de disponibilité à votre acceptation.</span></td></tr>`
          : ""
      }
      ${
        Number(devis.remisePourcent) > 0
          ? `<tr><td style="padding:4px 16px 4px 0;color:#6b6b78">Remise</td><td>${devis.remisePourcent} %</td></tr>`
          : ""
      }
      ${
        Number(devis.fraisDeplacement) > 0
          ? `<tr><td style="padding:4px 16px 4px 0;color:#6b6b78">Déplacement</td><td>${euros(Number(devis.fraisDeplacement))}</td></tr>`
          : ""
      }
      <tr><td style="padding:4px 16px 4px 0;color:#6b6b78">${devis.lignes ? "Total TTC" : "Total"}</td><td><strong>${euros(devis.prixTotal)}</strong></td></tr>
      ${
        devis.avecAcompte
          ? `<tr><td style="padding:4px 16px 4px 0;color:#6b6b78">Acompte à la réservation</td><td>${euros(devis.acompte)}</td></tr>`
          : ""
      }
    </table>
    <p style="margin-top:20px">Le détail se trouve sur la page du devis.</p>`;

  return envoyerEmail({
    destinataire: devis.emailClient,
    nom: devis.nomClient,
    sujet: `Votre devis X Detailing — ${euros(devis.prixTotal)}`,
    html: gabarit("Votre devis", corps, {
      libelle: "Voir et accepter le devis",
      href: `${origineSite()}/devis/${devis.token}`,
    }),
    action: "EMAIL_DEVIS",
    entite: "Devis",
    entiteId: devis.id,
  });
}

/**
 * L'opérateur vient de partir : le client peut suivre son approche.
 *
 * Le lien de suivi figure bien dans l'e-mail de confirmation, mais celui-ci
 * a pu être reçu des semaines plus tôt et enfoui dans la boîte de
 * réception. Le moment où l'on a besoin de la carte, c'est maintenant.
 */
export async function emailOperateurEnRoute(rdv: RendezVous) {
  const { client, adresse, pack, operateur } = await contexte(rdv);
  if (!client?.email) return { envoye: false, erreur: "client sans adresse e-mail" };

  const prestation = pack ? titrePrestation(pack.id, pack.nom) : "votre prestation";
  const qui = operateur ? operateur.prenom : "Votre opérateur";
  const corps = `
    <p>Bonjour ${client.prenom},</p>
    <p><strong>${qui} vient de partir</strong> et sera bientôt chez vous.</p>
    <table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:16px;font-size:15px">
      <tr><td style="padding:4px 16px 4px 0;color:#6b6b78">Prestation</td><td>${prestation} · ${dureeLisible(rdv.dureeMinutes)}</td></tr>
      <tr><td style="padding:4px 16px 4px 0;color:#6b6b78">Rendez-vous</td><td>${quand(rdv.dateHeure)}</td></tr>
      <tr><td style="padding:4px 16px 4px 0;color:#6b6b78">Adresse</td><td>${adresse?.adresse ?? ""}${adresse?.codePostal ? `, ${adresse.codePostal}` : ""} ${adresse?.ville ?? ""}</td></tr>
    </table>
    <p style="margin-top:20px">
      Suivez son approche en direct depuis le bouton ci-dessous : la carte affiche sa position et l'heure
      d'arrivée estimée, mises à jour pendant le trajet.
    </p>
    <p style="margin-top:16px;color:#6b6b78;font-size:13px">
      Pensez à laisser l'accès au véhicule libre, et une prise d'eau ou d'électricité accessible si vous en
      disposez.
    </p>`;

  return envoyerEmail({
    destinataire: client.email,
    nom: `${client.prenom} ${client.nom}`,
    sujet: `${qui} est en route — X Detailing`,
    html: gabarit("Votre opérateur arrive", corps, {
      libelle: "Suivre son arrivée",
      href: `${origineSite()}/suivi/${rdv.suiviToken}`,
    }),
    action: "EMAIL_EN_ROUTE",
    entite: "RendezVous",
    entiteId: rdv.id,
    rendezVous: rdv,
  });
}

/** Lien de paiement du solde, remis à l'issue de la prestation. */
export async function emailLienPaiement(rdv: RendezVous, lien: string, montant: number) {
  const { client, pack } = await contexte(rdv);
  if (!client?.email) return { envoye: false, erreur: "client sans adresse e-mail" };

  const prestation = pack ? titrePrestation(pack.id, pack.nom) : "votre prestation";
  const corps = `
    <p>Bonjour ${client.prenom},</p>
    <p>Votre prestation est terminée. Il reste à régler le solde.</p>
    <table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:16px;font-size:15px">
      <tr><td style="padding:4px 16px 4px 0;color:#6b6b78">Prestation</td><td>${prestation}</td></tr>
      <tr><td style="padding:4px 16px 4px 0;color:#6b6b78">Total</td><td>${euros(rdv.prixTotal)}</td></tr>
      ${rdv.acompteStatut === "PAYE" ? `<tr><td style="padding:4px 16px 4px 0;color:#6b6b78">Acompte déjà réglé</td><td>− ${euros(rdv.acompte)}</td></tr>` : ""}
      <tr><td style="padding:4px 16px 4px 0;color:#6b6b78">Solde à régler</td><td><strong>${euros(montant)}</strong></td></tr>
    </table>
    <p style="margin-top:20px">Le paiement se fait par carte, sur une page sécurisée de Stripe. Votre facture vous
    sera envoyée dès l'encaissement.</p>`;

  return envoyerEmail({
    destinataire: client.email,
    nom: `${client.prenom} ${client.nom}`,
    sujet: `Solde de votre prestation — ${euros(montant)}`,
    html: gabarit("Régler le solde", corps, { libelle: `Payer ${euros(montant)}`, href: lien }),
    action: "EMAIL_LIEN_PAIEMENT",
    entite: "RendezVous",
    entiteId: rdv.id,
    rendezVous: rdv,
  });
}

/** Facture, envoyée à la clôture du dossier. */
export async function emailFacture(rdv: RendezVous) {
  const { client, adresse, pack } = await contexte(rdv);
  if (!client?.email) return { envoye: false, erreur: "client sans adresse e-mail" };

  /*
   * Aucune pièce jointe.
   *
   * Le PDF attaché faisait partir ce message — et lui seul — en
   * indésirables : un fichier joint expédié depuis un domaine jeune sur IP
   * partagée est un déclencheur classique, alors que le lien de paiement,
   * sans pièce jointe, arrivait normalement. Les clients ne trouvaient donc
   * pas leur facture et ne laissaient pas d'avis.
   *
   * Le PDF n'a pas disparu : il se télécharge depuis la page de facture,
   * que le bouton de ce message ouvre.
   */

  const prestation = pack ? titrePrestation(pack.id, pack.nom) : "votre prestation";
  const corps = `
    <p>Bonjour ${client.prenom},</p>
    <p>Votre prestation est terminée. Votre facture est disponible en ligne.</p>
    <table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:16px;font-size:15px">
      <tr><td style="padding:4px 16px 4px 0;color:#6b6b78">Facture</td><td><strong>${rdv.numeroFacture ?? ""}</strong></td></tr>
      <tr><td style="padding:4px 16px 4px 0;color:#6b6b78">Prestation</td><td>${prestation}</td></tr>
      <tr><td style="padding:4px 16px 4px 0;color:#6b6b78">Date</td><td>${quand(rdv.dateHeure)}</td></tr>
      <tr><td style="padding:4px 16px 4px 0;color:#6b6b78">Lieu</td><td>${adresse?.adresse ?? ""}, ${adresse?.ville ?? ""}</td></tr>
      <tr><td style="padding:4px 16px 4px 0;color:#6b6b78">Total réglé</td><td><strong>${euros(rdv.prixTotal)}</strong></td></tr>
      ${ligneDeplacement(rdv)}
    </table>
    <p style="margin-top:20px">
      Le bouton ci-dessous ouvre votre facture, avec les photos avant et après la prestation. Vous pouvez
      la télécharger en PDF depuis cette page.
    </p>
    <!-- L'appel à l'avis était un lien texte noyé dans un paragraphe : les
         clients ne le voyaient pas, même en le cherchant sur un téléphone.
         C'est un vrai bouton, de la taille du bouton principal. -->
    <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="margin-top:28px;background:#f6f4ff;border-radius:12px">
      <tr><td style="padding:20px;text-align:center">
        <p style="margin:0 0 14px;font-size:16px;font-weight:600;color:#0c0c11">Votre avis compte</p>
        <p style="margin:0 0 16px;font-size:14px;line-height:1.5;color:#44444f">
          Quelques mots sur Google aident beaucoup une jeune entreprise, et ne prennent qu'une minute.
        </p>
        <a href="${ENTREPRISE.avisGoogle}" style="display:inline-block;background:#ffffff;border:2px solid #7b3cff;color:#6425e0;text-decoration:none;padding:14px 28px;border-radius:999px;font-weight:600;font-size:15px">
          ⭐ Laisser un avis Google
        </a>
      </td></tr>
    </table>`;

  return envoyerEmail({
    destinataire: client.email,
    nom: `${client.prenom} ${client.nom}`,
    sujet: `Facture ${rdv.numeroFacture ?? ""} — X Detailing`,
    html: gabarit("Votre facture", corps, {
      libelle: "Voir et télécharger ma facture",
      href: `${origineSite()}/suivi/${rdv.suiviToken}/facture`,
    }),
    action: "EMAIL_FACTURE",
    entite: "RendezVous",
    entiteId: rdv.id,
    rendezVous: rdv,
  });
}

/** Rendez-vous décalé : le client est prévenu de l'ancienne et de la nouvelle date. */
export async function emailRendezVousDecale(rdv: RendezVous, ancienneDate: Date) {
  const { client, adresse, pack } = await contexte(rdv);
  if (!client?.email) return { envoye: false, erreur: "client sans adresse e-mail" };

  const prestation = pack ? titrePrestation(pack.id, pack.nom) : "votre prestation";
  const corps = `
    <p>Bonjour ${client.prenom},</p>
    <p>Votre rendez-vous a été déplacé.</p>
    <table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:16px;font-size:15px">
      <tr><td style="padding:4px 16px 4px 0;color:#6b6b78">Prestation</td><td>${prestation}</td></tr>
      <tr><td style="padding:4px 16px 4px 0;color:#6b6b78">Ancienne date</td><td style="text-decoration:line-through;color:#6b6b78">${quand(ancienneDate)}</td></tr>
      <tr><td style="padding:4px 16px 4px 0;color:#6b6b78">Nouvelle date</td><td><strong>${quand(rdv.dateHeure)}</strong></td></tr>
      <tr><td style="padding:4px 16px 4px 0;color:#6b6b78">Adresse</td><td>${adresse?.adresse ?? ""}, ${adresse?.ville ?? ""}</td></tr>
    </table>
    <p style="margin-top:20px">Si cette nouvelle date ne vous convient pas, répondez à ce message ou appelez-nous.</p>`;

  return envoyerEmail({
    destinataire: client.email,
    nom: `${client.prenom} ${client.nom}`,
    sujet: `Votre rendez-vous est déplacé au ${quand(rdv.dateHeure)}`,
    html: gabarit("Rendez-vous déplacé", corps, {
      libelle: "Voir mon rendez-vous",
      href: `${origineSite()}/suivi/${rdv.suiviToken}`,
    }),
    action: "EMAIL_RDV_DECALE",
    entite: "RendezVous",
    entiteId: rdv.id,
    rendezVous: rdv,
  });
}

/** Rendez-vous annulé. */
export async function emailRendezVousAnnule(rdv: RendezVous, motif?: string | null) {
  const { client, pack } = await contexte(rdv);
  if (!client?.email) return { envoye: false, erreur: "client sans adresse e-mail" };

  const prestation = pack ? titrePrestation(pack.id, pack.nom) : "votre prestation";
  const corps = `
    <p>Bonjour ${client.prenom},</p>
    <p>Votre rendez-vous ${prestation} du ${quand(rdv.dateHeure)} a été annulé.</p>
    ${motif ? `<p>Motif : ${motif}</p>` : ""}
    <p>Si vous souhaitez reprendre un créneau, notre site reste à votre disposition — ou appelez-nous, nous trouverons une date.</p>`;

  return envoyerEmail({
    destinataire: client.email,
    nom: `${client.prenom} ${client.nom}`,
    sujet: `Annulation de votre rendez-vous du ${quand(rdv.dateHeure)}`,
    html: gabarit("Rendez-vous annulé", corps, {
      libelle: "Reprendre un créneau",
      href: origineSite(),
    }),
    action: "EMAIL_RDV_ANNULE",
    entite: "RendezVous",
    entiteId: rdv.id,
    rendezVous: rdv,
  });
}

/**
 * Mission envoyée à l'opérateur dès qu'un rendez-vous lui revient.
 *
 * Le SMS tient en 160 caractères : il annonce. L'e-mail porte ce qu'il faut
 * pour s'organiser — adresse complète, téléphone du client, véhicule,
 * durée, options — et le lien vers son espace.
 */
export async function emailAffectationOperateur(rdv: RendezVous) {
  const { client, adresse, pack, operateur } = await contexte(rdv);
  if (!operateur?.email) return { envoye: false, erreur: "opérateur sans adresse e-mail" };

  const prestation = pack ? titrePrestation(pack.id, pack.nom) : "une prestation";
  const corps = `
    <p>Bonjour ${operateur.prenom},</p>
    <p>Un nouveau rendez-vous vous est attribué.</p>
    <table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:16px;font-size:15px">
      <tr><td style="padding:4px 16px 4px 0;color:#6b6b78">Quand</td><td><strong>${quand(rdv.dateHeure)}</strong></td></tr>
      <tr><td style="padding:4px 16px 4px 0;color:#6b6b78">Prestation</td><td>${prestation} · ${dureeLisible(rdv.dureeMinutes)}</td></tr>
      <tr><td style="padding:4px 16px 4px 0;color:#6b6b78">Client</td><td>${client?.prenom ?? ""} ${client?.nom ?? ""} · ${client?.telephone ?? ""}</td></tr>
      <tr><td style="padding:4px 16px 4px 0;color:#6b6b78">Adresse</td><td>${adresse?.adresse ?? ""}${adresse?.codePostal ? `, ${adresse.codePostal}` : ""} ${adresse?.ville ?? ""}</td></tr>
      ${rdv.notes ? `<tr><td style="padding:4px 16px 4px 0;color:#6b6b78">Précisions</td><td>${rdv.notes}</td></tr>` : ""}
    </table>
    <p style="margin-top:20px">Le détail, les photos et le déroulé de la prestation sont dans votre espace opérateur.</p>`;

  return envoyerEmail({
    destinataire: operateur.email,
    nom: `${operateur.prenom} ${operateur.nom}`,
    sujet: `Nouveau rendez-vous — ${quand(rdv.dateHeure)}`,
    html: gabarit("Votre prochaine intervention", corps, {
      libelle: "Ouvrir mon espace",
      href: `${origineSite()}/operateur/rendez-vous/${rdv.id}`,
    }),
    action: "EMAIL_AFFECTATION_OPERATEUR",
    entite: "RendezVous",
    entiteId: rdv.id,
    rendezVous: rdv,
  });
}

/**
 * Envoi de contrôle : la facture type, à l'adresse de son choix.
 *
 * Reprend exactement le chemin réel — même gabarit, même génération de PDF,
 * même lien d'avis — sur une facture fictive. Sans cela, il faudrait
 * clôturer une vraie prestation pour vérifier que la chaîne fonctionne.
 */
/**
 * Lavage proposé à un laveur qui n'a pas l'application : sans ce message, il
 * n'aurait aucun moyen de le savoir. Ni nom, ni téléphone, ni rue du client :
 * rien n'est encore décidé.
 */
export async function emailDemandeLavage(rdv: RendezVous, laveur: { prenom: string; nom: string; email: string | null }) {
  if (!laveur.email) return { envoye: false, erreur: "opérateur sans adresse e-mail" };
  const { adresse, pack } = await contexte(rdv);
  const ville = adresse?.ville ?? "votre secteur";
  return envoyerEmail({
    destinataire: laveur.email,
    nom: `${laveur.prenom} ${laveur.nom}`,
    sujet: `Un lavage a été demandé à ${ville}`,
    html: gabarit(
      `Un lavage a été demandé à ${ville}`,
      `<p>Bonjour ${laveur.prenom},</p>
       <p><strong>${quand(rdv.dateHeure)}</strong><br>${pack ? titrePrestation(pack.id, pack.nom) : "Prestation"} · ${dureeLisible(rdv.dureeMinutes)}</p>
       <p>Le premier qui accepte prend le rendez-vous.</p>`,
      { libelle: "Voir la demande", href: `${origineSite()}/operateur/demandes/${rdv.id}` }
    ),
    action: "EMAIL_DEMANDE_LAVAGE",
    entite: "RendezVous",
    entiteId: rdv.id,
    rendezVous: rdv,
  });
}

export async function emailFactureTest(destinataire: string) {
  const facture = factureDemo();
  // Sans pièce jointe, comme le message réel : un envoi de contrôle qui ne
  // reproduit pas ce que reçoit le client ne contrôle rien.

  const lienSuivi = `${origineSite()}/suivi/${facture.suiviToken}`;
  const corps = `
    <p>Bonjour,</p>
    <p>Ceci est un <strong>envoi de contrôle</strong> de X Detailing. Il reprend exactement la facture
    envoyée à vos clients à la fin d'une prestation, sur un dossier fictif.</p>
    <table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:16px;font-size:15px">
      <tr><td style="padding:4px 16px 4px 0;color:#6b6b78">Facture</td><td><strong>${facture.numeroFacture}</strong></td></tr>
      <tr><td style="padding:4px 16px 4px 0;color:#6b6b78">Prestation</td><td>Lavage intérieur + extérieur</td></tr>
      <tr><td style="padding:4px 16px 4px 0;color:#6b6b78">Date</td><td>${quand(facture.dateHeure)}</td></tr>
      <tr><td style="padding:4px 16px 4px 0;color:#6b6b78">Total réglé</td><td><strong>${euros(facture.prixTotal)}</strong></td></tr>
      <tr><td style="padding:4px 16px 4px 0;color:#6b6b78">Dont déplacement</td><td>${euros(facture.fraisDeplacement)} (19 km)</td></tr>
    </table>
    <p style="margin-top:20px">
      La facture n'est plus jointe au message : elle se télécharge depuis la page, ce qui évite de la faire
      classer en indésirables.
    </p>
    <p style="margin-top:16px">
      Le lien d'avis d'un vrai client ressemble à celui-ci :
      <a href="${lienSuivi}#avis" style="color:#6d3cf5">noter la prestation en un clic</a>.
      Sur cet envoi de contrôle il mène à une page introuvable, puisque le dossier n'existe pas.
    </p>`;

  return envoyerEmail({
    destinataire,
    nom: "Envoi de contrôle",
    sujet: "Test X Detailing — facture et lien d'avis",
    html: gabarit("Envoi de contrôle", corps, { libelle: "Ouvrir le site", href: origineSite() }),
    action: "EMAIL_TEST",
    entite: "Systeme",
    entiteId: "test",
  });
}

/* ── Espace Pro ────────────────────────────────────────────────────────── */

/** Les informations d'un rendez-vous professionnel, pour les messages. */
async function contextePro(rdv: RendezVous) {
  const [entreprise, site, pack, contrat] = await Promise.all([
    rdv.entrepriseId ? db.entreprise.findUnique({ where: { id: rdv.entrepriseId } }) : Promise.resolve(null),
    db.adresse.findUnique({ where: { id: rdv.adresseId } }),
    db.pack.findUnique({ where: { id: rdv.packId } }),
    rdv.contratId ? db.contrat.findUnique({ where: { id: rdv.contratId } }) : Promise.resolve(null),
  ]);
  const vehicule = await db.vehicule.findUnique({ where: { id: rdv.vehiculeId } });
  return { entreprise, site, pack, contrat, vehicule };
}

/** Les trois montants d'un rendez-vous professionnel, en tableau. */
function lignesMontantsPro(rdv: RendezVous) {
  const ht = rdv.prixHt != null ? Number(rdv.prixHt) : null;
  const tva = rdv.montantTva != null ? Number(rdv.montantTva) : null;
  if (ht == null || tva == null) {
    return `<tr><td style="padding:4px 16px 4px 0;color:#6b6b78">Total</td><td><strong>${euros(Number(rdv.prixTotal))}</strong></td></tr>`;
  }
  return `
    <tr><td style="padding:4px 16px 4px 0;color:#6b6b78">Total HT</td><td>${euros(ht)}</td></tr>
    <tr><td style="padding:4px 16px 4px 0;color:#6b6b78">TVA ${Math.round(Number(rdv.tauxTva ?? 0.2) * 100)} %</td><td>${euros(tva)}</td></tr>
    <tr><td style="padding:4px 16px 4px 0;color:#6b6b78">Total TTC</td><td><strong>${euros(Number(rdv.prixTotal))}</strong></td></tr>`;
}

/**
 * Invitation à rejoindre un espace professionnel.
 *
 * Le lien porte le jeton en clair : c'est la seule fois où il existe, et
 * c'est pour cela qu'il est à usage unique et daté. Le destinataire choisit
 * son mot de passe lui-même — nous n'en fabriquons jamais un pour lui.
 */
export async function emailInvitationPro(params: {
  destinataire: string;
  raisonSociale: string;
  role: string;
  jeton: string;
  expireLe: Date;
  entrepriseId: string;
}) {
  const lien = `${origineSite()}/pro/invitation/${params.jeton}`;
  const corps = `
    <p>Bonjour,</p>
    <p><strong>${params.raisonSociale}</strong> dispose désormais d'un Espace Pro X Detailing, et vous y êtes invité${
      params.role === "PRO_COMPTABLE" ? " en tant que comptable" : ""
    }.</p>
    <p>Vous y réserverez vos lavages sur nos disponibilités réelles, suivrez vos prestations et retrouverez vos factures.</p>
    <p style="margin-top:16px;font-size:14px;color:#6b6b78">Ce lien est personnel, à usage unique, et expire le ${quand(params.expireLe)}.</p>`;

  return envoyerEmail({
    destinataire: params.destinataire,
    sujet: `Votre Espace Pro X Detailing — ${params.raisonSociale}`,
    html: gabarit("Créez votre accès", corps, { libelle: "Choisir mon mot de passe", href: lien }),
    action: "EMAIL_INVITATION_PRO",
    entite: "Entreprise",
    entiteId: params.entrepriseId,
  });
}

/** L'espace d'une société vient d'être activé : elle peut réserver. */
export async function emailEspaceProActive(params: {
  destinataire: string;
  raisonSociale: string;
  entrepriseId: string;
}) {
  const corps = `
    <p>Bonjour,</p>
    <p>L'Espace Pro de <strong>${params.raisonSociale}</strong> est activé. Vous pouvez réserver dès maintenant,
    sur nos disponibilités réelles, aux conditions de votre contrat.</p>`;
  return envoyerEmail({
    destinataire: params.destinataire,
    sujet: "Votre Espace Pro est activé",
    html: gabarit("Votre espace est ouvert", corps, {
      libelle: "Ouvrir mon espace",
      href: `${origineSite()}/espace-pro`,
    }),
    action: "EMAIL_ESPACE_PRO_ACTIVE",
    entite: "Entreprise",
    entiteId: params.entrepriseId,
  });
}

/** Avis de réservation professionnelle, adressé à la direction. */
export async function emailNouveauRdvPro(rdv: RendezVous) {
  if (!ENTREPRISE.email) return { envoye: false, erreur: "adresse de contact non configurée" };
  const { entreprise, site, pack, vehicule } = await contextePro(rdv);

  const corps = `
    <p>Nouvelle réservation depuis l'Espace Pro.</p>
    <table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:16px;font-size:15px">
      <tr><td style="padding:4px 16px 4px 0;color:#6b6b78">Société</td><td><strong>${entreprise?.raisonSociale ?? ""}</strong></td></tr>
      <tr><td style="padding:4px 16px 4px 0;color:#6b6b78">Quand</td><td><strong>${quand(rdv.dateHeure)}</strong></td></tr>
      <tr><td style="padding:4px 16px 4px 0;color:#6b6b78">Prestation</td><td>${pack?.nom ?? ""} · ${dureeLisible(rdv.dureeMinutes)}</td></tr>
      <tr><td style="padding:4px 16px 4px 0;color:#6b6b78">Véhicule</td><td>${vehicule?.immatriculation ?? ""}${vehicule?.modele ? ` · ${vehicule.modele}` : ""}</td></tr>
      <tr><td style="padding:4px 16px 4px 0;color:#6b6b78">Site</td><td>${site?.libelle ? `${site.libelle} — ` : ""}${site?.adresse ?? ""} ${site?.ville ?? ""}</td></tr>
      ${rdv.pretPour ? `<tr><td style="padding:4px 16px 4px 0;color:#6b6b78">Prêt pour</td><td>${rdv.pretPour}</td></tr>` : ""}
      ${lignesMontantsPro(rdv)}
    </table>
    ${rdv.commentairePro ? `<p style="margin-top:16px">« ${rdv.commentairePro} »</p>` : ""}
    ${rdv.statut === "EN_ATTENTE" ? `<p style="margin-top:16px"><strong>Ce rendez-vous attend votre accord.</strong></p>` : ""}`;

  return envoyerEmail({
    destinataire: ENTREPRISE.email,
    sujet: `RDV pro — ${entreprise?.raisonSociale ?? ""} — ${quand(rdv.dateHeure)}`,
    html: gabarit("Réservation professionnelle", corps, {
      libelle: "Ouvrir le dossier",
      href: `${origineSite()}/back-office/rendez-vous/${rdv.id}`,
    }),
    action: "EMAIL_RDV_PRO",
    entite: "RendezVous",
    entiteId: rdv.id,
    rendezVous: rdv,
  });
}

/** Confirmation adressée au professionnel qui vient de réserver. */
export async function emailConfirmationRdvPro(rdv: RendezVous, destinataire: string) {
  const { entreprise, site, pack, vehicule } = await contextePro(rdv);
  const enAttente = rdv.statut === "EN_ATTENTE";

  const corps = `
    <p>Bonjour,</p>
    <p>${
      enAttente
        ? "Votre demande de rendez-vous est bien reçue. Nous vous confirmons le créneau très vite."
        : "Votre rendez-vous est confirmé."
    }</p>
    <table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:16px;font-size:15px">
      <tr><td style="padding:4px 16px 4px 0;color:#6b6b78">Quand</td><td><strong>${quand(rdv.dateHeure)}</strong></td></tr>
      <tr><td style="padding:4px 16px 4px 0;color:#6b6b78">Véhicule</td><td>${vehicule?.immatriculation ?? ""}${vehicule?.modele ? ` · ${vehicule.modele}` : ""}</td></tr>
      <tr><td style="padding:4px 16px 4px 0;color:#6b6b78">Prestation</td><td>${pack?.nom ?? ""}</td></tr>
      <tr><td style="padding:4px 16px 4px 0;color:#6b6b78">Lieu</td><td>${site?.libelle ? `${site.libelle} — ` : ""}${site?.adresse ?? ""} ${site?.ville ?? ""}</td></tr>
      ${rdv.pretPour ? `<tr><td style="padding:4px 16px 4px 0;color:#6b6b78">Prêt pour</td><td>${rdv.pretPour}</td></tr>` : ""}
      ${lignesMontantsPro(rdv)}
    </table>
    <p style="margin-top:20px;font-size:14px;color:#6b6b78">${entreprise?.raisonSociale ?? ""} — aucun règlement n'est demandé à la réservation : la facture suit la prestation.</p>`;

  return envoyerEmail({
    destinataire,
    sujet: `${enAttente ? "Demande reçue" : "Rendez-vous confirmé"} — ${quand(rdv.dateHeure)}`,
    html: gabarit(enAttente ? "Demande bien reçue" : "C'est noté", corps, {
      libelle: "Voir dans mon espace",
      href: `${origineSite()}/espace-pro/rendez-vous`,
    }),
    action: "EMAIL_CONFIRMATION_RDV_PRO",
    entite: "RendezVous",
    entiteId: rdv.id,
    rendezVous: rdv,
  });
}

/** Les coordonnées de virement, ou rien si elles ne sont pas renseignées. */
function blocVirement() {
  if (!ENTREPRISE.iban) return "";
  return `<p style="margin-top:16px;font-size:14px">Règlement par virement : <strong>${ENTREPRISE.iban}</strong>${
    ENTREPRISE.bic ? ` · BIC ${ENTREPRISE.bic}` : ""
  }</p>`;
}

/** La facture d'une prestation professionnelle, à son émission. */
export async function emailFacturePro(rdv: RendezVous, destinataire: string) {
  const { entreprise, pack, vehicule } = await contextePro(rdv);
  const corps = `
    <p>Bonjour,</p>
    <p>Voici la facture <strong>${rdv.numeroFacture}</strong> pour la prestation du ${quand(rdv.dateHeure)}.</p>
    <table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:16px;font-size:15px">
      <tr><td style="padding:4px 16px 4px 0;color:#6b6b78">Prestation</td><td>${pack?.nom ?? ""}</td></tr>
      <tr><td style="padding:4px 16px 4px 0;color:#6b6b78">Véhicule</td><td>${vehicule?.immatriculation ?? ""}${vehicule?.modele ? ` · ${vehicule.modele}` : ""}</td></tr>
      ${lignesMontantsPro(rdv)}
      ${rdv.dateEcheance ? `<tr><td style="padding:4px 16px 4px 0;color:#6b6b78">À régler avant le</td><td><strong>${formatParis(rdv.dateEcheance, { dateStyle: "long" })}</strong></td></tr>` : ""}
    </table>
    ${blocVirement()}
    <p style="margin-top:20px;font-size:12px;color:#6b6b78">${MENTIONS_PRO.penalitesRetard} ${MENTIONS_PRO.indemniteRecouvrement}</p>`;

  return envoyerEmail({
    destinataire,
    sujet: `Facture ${rdv.numeroFacture} — ${entreprise?.raisonSociale ?? "X Detailing"}`,
    html: gabarit("Votre facture", corps, {
      libelle: "Télécharger la facture",
      href: `${origineSite()}/espace-pro/factures`,
    }),
    action: "EMAIL_FACTURE_PRO",
    entite: "RendezVous",
    entiteId: rdv.id,
    rendezVous: rdv,
  });
}

/**
 * Relance d'une facture professionnelle.
 *
 * Le ton suit le jalon : à J-3 c'est un rappel, après l'échéance c'est une
 * relance. Les deux restent courtois — un client en retard reste un client.
 */
export async function emailRelanceFacturePro(rdv: RendezVous, jours: number, destinataire: string) {
  const avantEcheance = jours < 0;
  const echeance = rdv.dateEcheance ? formatParis(rdv.dateEcheance, { dateStyle: "long" }) : "";
  const corps = `
    <p>Bonjour,</p>
    <p>${
      avantEcheance
        ? `La facture <strong>${rdv.numeroFacture}</strong> arrive à échéance le ${echeance}.`
        : `La facture <strong>${rdv.numeroFacture}</strong>, échue le ${echeance}, n'a pas encore été réglée.`
    }</p>
    <table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:16px;font-size:15px">
      ${lignesMontantsPro(rdv)}
    </table>
    ${blocVirement()}
    <p style="margin-top:16px;font-size:14px;color:#6b6b78">Si le règlement vient d'être émis, considérez ce message comme sans objet.</p>`;

  return envoyerEmail({
    destinataire,
    sujet: avantEcheance
      ? `Rappel — facture ${rdv.numeroFacture} à échéance`
      : `Relance — facture ${rdv.numeroFacture}`,
    html: gabarit(avantEcheance ? "Échéance proche" : "Facture en attente de règlement", corps, {
      libelle: "Voir la facture",
      href: `${origineSite()}/espace-pro/factures`,
    }),
    action: "EMAIL_RELANCE_FACTURE_PRO",
    entite: "RendezVous",
    entiteId: rdv.id,
    rendezVous: rdv,
  });
}

/** Un professionnel a demandé un espace depuis la page publique. */
export async function emailDemandeEspacePro(params: {
  entrepriseId: string;
  raisonSociale: string;
  siret: string;
  contact: string;
  email: string;
  telephone: string;
  message: string | null;
  /** La société avait déjà été retirée : sa fiche a été rouverte. */
  retour?: boolean;
}) {
  if (!ENTREPRISE.email) return { envoye: false, erreur: "adresse de contact non configurée" };
  const corps = `
    <p>Un professionnel demande l'ouverture d'un Espace Pro.</p>
    ${
      params.retour
        ? `<p style="margin-top:12px;padding:10px 14px;border-radius:10px;background:#fff6e5;color:#8a5a00">
             Cette société avait déjà été retirée de l'Espace Pro. Sa fiche a été rouverte avec tout
             son historique : ses anciens rendez-vous et ses anciennes factures lui sont toujours rattachés.
           </p>`
        : ""
    }
    <table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:16px;font-size:15px">
      <tr><td style="padding:4px 16px 4px 0;color:#6b6b78">Société</td><td><strong>${params.raisonSociale}</strong></td></tr>
      <tr><td style="padding:4px 16px 4px 0;color:#6b6b78">SIRET</td><td>${params.siret}</td></tr>
      <tr><td style="padding:4px 16px 4px 0;color:#6b6b78">Contact</td><td>${params.contact} · ${params.telephone}</td></tr>
      <tr><td style="padding:4px 16px 4px 0;color:#6b6b78">E-mail</td><td>${params.email}</td></tr>
    </table>
    ${params.message ? `<p style="margin-top:16px">« ${params.message} »</p>` : ""}
    <p style="margin-top:16px">Le compte est créé en attente : il ne peut rien réserver tant que le contrat n'est pas posé.</p>`;

  return envoyerEmail({
    destinataire: ENTREPRISE.email,
    sujet: `Demande d'Espace Pro — ${params.raisonSociale}${params.retour ? " (retour)" : ""}`,
    html: gabarit("Nouvelle demande professionnelle", corps, {
      libelle: "Ouvrir la fiche",
      href: `${origineSite()}/back-office/espaces-pro/${params.entrepriseId}`,
    }),
    action: "EMAIL_DEMANDE_ESPACE_PRO",
    entite: "Entreprise",
    entiteId: params.entrepriseId,
  });
}

/** Ce qu'un visiteur a tapé ne doit pas pouvoir devenir du HTML dans la boîte de la direction. */
const texteSur = (valeur: string) =>
  valeur.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Un visiteur a rempli le formulaire de la page contact. */
export async function emailDemandeContact(params: {
  reference: string;
  nom: string;
  telephone: string;
  email: string;
  ville: string;
  formule: string | null;
  vehicule: string | null;
  message: string | null;
}) {
  if (!ENTREPRISE.email) return { envoye: false, erreur: "adresse de contact non configurée" };
  const ligne = (libelle: string, valeur: string | null) =>
    valeur
      ? `<tr><td style="padding:4px 16px 4px 0;color:#6b6b78">${libelle}</td><td>${texteSur(valeur)}</td></tr>`
      : "";
  const corps = `
    <p>Une demande de réservation ou de devis est arrivée par la page contact.</p>
    <table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:16px;font-size:15px">
      <tr><td style="padding:4px 16px 4px 0;color:#6b6b78">Nom</td><td><strong>${texteSur(params.nom)}</strong></td></tr>
      ${ligne("Téléphone", params.telephone)}
      ${ligne("E-mail", params.email)}
      ${ligne("Ville", params.ville)}
      ${ligne("Formule", params.formule)}
      ${ligne("Véhicule", params.vehicule)}
    </table>
    ${params.message ? `<p style="margin-top:16px;white-space:pre-line">« ${texteSur(params.message)} »</p>` : ""}
    <p style="margin-top:16px">Rien n'est réservé : la personne attend un rappel ou un message.</p>`;

  return envoyerEmail({
    destinataire: ENTREPRISE.email,
    sujet: `Demande de contact — ${params.nom.replace(/[\r\n]+/g, " ")}`,
    html: gabarit("Nouvelle demande de contact", corps),
    action: "EMAIL_DEMANDE_CONTACT",
    entite: "Contact",
    entiteId: params.reference,
  });
}

/** Un contrat arrive à son terme : la direction est prévenue à J-60, J-30, J-7. */
export async function emailFinContratProche(params: {
  entrepriseId: string;
  raisonSociale: string;
  dateFin: Date;
  jours: number;
}) {
  if (!ENTREPRISE.email) return { envoye: false, erreur: "adresse de contact non configurée" };
  const corps = `
    <p>Le contrat de <strong>${params.raisonSociale}</strong> se termine le ${formatParis(params.dateFin, { dateStyle: "long" })},
    dans ${params.jours} jour${params.jours > 1 ? "s" : ""}.</p>
    <p>Passé cette date et sans reconduction, la société gardera l'accès à ses factures mais ne pourra plus réserver.</p>`;
  return envoyerEmail({
    destinataire: ENTREPRISE.email,
    sujet: `Contrat ${params.raisonSociale} — fin dans ${params.jours} jours`,
    html: gabarit("Contrat à renouveler", corps, {
      libelle: "Ouvrir la fiche",
      href: `${origineSite()}/back-office/espaces-pro/${params.entrepriseId}`,
    }),
    action: "EMAIL_FIN_CONTRAT_PRO",
    entite: "Entreprise",
    entiteId: params.entrepriseId,
  });
}

/** Le relevé du mois écoulé, adressé au professionnel et à son comptable. */
export async function emailReleveMensuel(params: {
  destinataire: string;
  entrepriseId: string;
  raisonSociale: string;
  libelleMois: string;
  nbVehicules: number;
  totalHt: number;
  totalTtc: number;
  resteDu: number;
}) {
  const corps = `
    <p>Bonjour,</p>
    <p>Voici le relevé de <strong>${params.libelleMois}</strong> pour ${params.raisonSociale}.</p>
    <table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:16px;font-size:15px">
      <tr><td style="padding:4px 16px 4px 0;color:#6b6b78">Véhicules traités</td><td><strong>${params.nbVehicules}</strong></td></tr>
      <tr><td style="padding:4px 16px 4px 0;color:#6b6b78">Total HT</td><td>${euros(params.totalHt)}</td></tr>
      <tr><td style="padding:4px 16px 4px 0;color:#6b6b78">Total TTC</td><td><strong>${euros(params.totalTtc)}</strong></td></tr>
      <tr><td style="padding:4px 16px 4px 0;color:#6b6b78">Reste dû</td><td>${euros(params.resteDu)}</td></tr>
    </table>
    <p style="margin-top:16px;font-size:14px;color:#6b6b78">Ce relevé récapitule les factures du mois : il ne les remplace pas et n'est pas lui-même une facture.</p>`;

  return envoyerEmail({
    destinataire: params.destinataire,
    sujet: `Relevé ${params.libelleMois} — ${params.raisonSociale}`,
    html: gabarit("Votre relevé mensuel", corps, {
      libelle: "Voir le détail",
      href: `${origineSite()}/espace-pro/factures`,
    }),
    action: "EMAIL_RELEVE_MENSUEL",
    entite: "Entreprise",
    entiteId: params.entrepriseId,
  });
}

/**
 * Code de vérification d'un compte client.
 *
 * Aucun nom dans le message : il part vers une adresse que personne n'a
 * encore prouvée, et un texte choisi par l'expéditeur en ferait un outil
 * d'hameçonnage à notre en-tête.
 */
export async function emailCodeCompte(params: { destinataire: string; code: string; usage: "INSCRIPTION" | "MOT_DE_PASSE"; minutes: number }) {
  const inscription = params.usage === "INSCRIPTION";
  const corps = `
    <p>Bonjour,</p>
    <p>${inscription ? "Voici le code qui confirme votre adresse dans l'application X Detailing :" : "Voici le code pour choisir un nouveau mot de passe :"}</p>
    <p style="font-size:32px;font-weight:700;letter-spacing:.25em;color:#0c0c11">${params.code}</p>
    <p style="font-size:14px;color:#6b6b78">Il est valable ${params.minutes} minutes. Ne le communiquez à personne : X Detailing ne vous le demandera jamais. Si vous n'êtes pas à l'origine de cette demande, ignorez ce message.</p>`;
  return envoyerEmail({
    destinataire: params.destinataire,
    // Le code reste hors de l'objet, que le journal d'audit conserve.
    sujet: inscription ? "Votre code X Detailing" : "Nouveau mot de passe X Detailing",
    html: gabarit(inscription ? "Confirmez votre adresse" : "Nouveau mot de passe", corps),
    action: "EMAIL_CODE_COMPTE",
    entite: "CodeCompte",
    entiteId: params.usage,
  });
}

/** Inscription demandée avec une adresse qui a déjà un compte. */
export async function emailCompteExistant(destinataire: string) {
  const corps = `
    <p>Bonjour,</p>
    <p>Quelqu'un vient de demander un compte avec votre adresse, mais vous en avez déjà un. Connectez-vous avec votre mot de passe habituel, ou choisissez « Mot de passe oublié » dans l'application.</p>
    <p style="font-size:14px;color:#6b6b78">Si ce n'était pas vous, rien n'a changé et vous n'avez rien à faire.</p>`;
  return envoyerEmail({
    destinataire,
    sujet: "Vous avez déjà un compte X Detailing",
    html: gabarit("Vous avez déjà un compte", corps),
    action: "EMAIL_COMPTE_EXISTANT",
    entite: "CodeCompte",
    entiteId: "INSCRIPTION",
  });
}

/* ── Réseau de licenciés ─────────────────────────────────────────────── */

const echapper = (t: string) => t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
type ContactLicencie = { id: string; prenom: string; nom: string; email: string; villeSouhaitee?: string | null };

/** À la direction : un dossier à lire. */
export async function emailCandidatureLicencie(l: ContactLicencie) {
  const destinataire = ENTREPRISE.email;
  if (!destinataire) return { envoye: false, erreur: "aucune adresse de contact configurée" };
  return envoyerEmail({
    destinataire,
    sujet: "Une candidature de licencié est arrivée",
    html: gabarit("Un nouveau dossier à lire", `<p>${echapper(`${l.prenom} ${l.nom}`)} souhaite rejoindre le réseau${l.villeSouhaitee ? `, à ${echapper(l.villeSouhaitee)}` : ""}.</p><p>Rien ne s'ouvre sans votre validation.</p>`, { libelle: "Ouvrir le dossier", href: `${origineSite()}/back-office/reseau/licencies/${l.id}` }),
    action: "EMAIL_CANDIDATURE_LICENCIE",
    entite: "Licencie",
    entiteId: l.id,
  });
}

/** Au licencié accepté : il choisit son mot de passe. */
export async function emailAccesLicencie(l: ContactLicencie, jeton: string) {
  return envoyerEmail({
    destinataire: l.email,
    nom: `${l.prenom} ${l.nom}`,
    sujet: "Bienvenue dans le réseau X Detailing",
    html: gabarit(
      "Votre dossier est accepté",
      `<p>Bonjour ${echapper(l.prenom)},</p><p>Choisissez votre mot de passe, puis connectez-vous dans l'application X Detailing, côté professionnel. Dans votre profil, terminez la connexion à Stripe : c'est ce qui vous permet d'être payé, et d'ouvrir votre secteur.</p><p style="margin-top:16px;font-size:14px;color:#6b6b78">Ce lien est personnel. Il sert une fois et expire dans sept jours.</p>`,
      { libelle: "Choisir mon mot de passe", href: `${origineSite()}/licence/acces/${jeton}` }
    ),
    action: "EMAIL_ACCES_LICENCIE",
    entite: "Licencie",
    entiteId: l.id,
  });
}

/** Au laveur de l'équipe : il choisit son mot de passe. */
export async function emailAccesLaveur(o: { id: string; prenom: string; nom: string; email: string }, jeton: string) {
  return envoyerEmail({
    destinataire: o.email,
    nom: `${o.prenom} ${o.nom}`,
    sujet: "Votre accès à X Detailing",
    html: gabarit(
      "Votre accès est prêt",
      `<p>Bonjour ${echapper(o.prenom)},</p><p>Choisissez votre mot de passe, puis connectez-vous dans l'application X Detailing avec cette adresse e-mail. Vous y trouverez votre planning et vos lavages.</p><p style="margin-top:16px;font-size:14px;color:#6b6b78">Ce lien est personnel. Il sert une fois et expire dans sept jours.</p>`,
      { libelle: "Choisir mon mot de passe", href: `${origineSite()}/licence/acces/${jeton}` }
    ),
    action: "EMAIL_ACCES_LAVEUR",
    entite: "Operateur",
    entiteId: o.id,
  });
}

export async function emailFactureReseau(p: { destinataire: string; factureId: string; numero: string; mois: string; totalTtc: number; reste: number }) {
  return envoyerEmail({
    destinataire: p.destinataire,
    sujet: `Facture ${p.numero}, ${p.mois}`,
    html: gabarit(
      `Votre relevé de ${p.mois}`,
      `<p>Bonjour,</p><p>La part X Detailing sur vos lavages du mois s'élève à <strong>${euros(p.totalTtc)}</strong> TTC. ${p.reste > 0 ? `Il reste ${euros(p.reste)} à régler, le reste a déjà été retenu sur les paiements en ligne.` : p.reste < 0 ? `X Detailing vous reverse ${euros(-p.reste)}.` : "Tout a déjà été retenu sur les paiements en ligne : vous n'avez rien à régler."}</p><p>Le détail et le PDF sont dans l'application, rubrique « Ma licence ».</p>`,
      { libelle: "Voir mon espace", href: `${origineSite()}/operateur/licence` }
    ),
    action: "EMAIL_FACTURE_RESEAU",
    entite: "FactureReseau",
    entiteId: p.factureId,
  });
}
