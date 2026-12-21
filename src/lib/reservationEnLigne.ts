/**
 * Réservation en ligne d'un particulier, commune au site et à l'application :
 * mêmes contrôles, même prix recalculé, même acompte.
 */
import type { CategorieVehicule } from "@/lib/types";
import { db, historiserRdv } from "@/lib/db";
import { packAvecTarifs } from "@/lib/queries";
import { CATEGORIES_VEHICULE, ajouterALaFiche, chiffresTelephone, trouverOuCreerClient } from "@/lib/clients";
import { ficheDuCompte, type CompteClient } from "@/lib/espaceClient";
import { creerRendezVous } from "@/lib/rendezVous";
import { creneauxDisponibles, dateLocale } from "@/lib/disponibilites";
import { deplacementPourAdresse } from "@/lib/bareme";
import { distanceHorsDePortee, geocoderDansLaZone } from "@/lib/zone";
import { verifierCode } from "@/lib/codePromo";
import { lireEmailSaisi } from "@/lib/adresseEmail";
import { emailConfirmationReservation, emailNouvelleReservation } from "@/lib/email";
import { MODELES_SMS, smsAuClient } from "@/lib/sms";
import { titrePrestation } from "@/lib/prestationsPubliques";
import { libelleDateHeure } from "@/lib/heure";
import { journaliser } from "@/lib/audit";
import { creerSessionPaiement, libererReservation, libererReservationsExpirees, paiementEnLigneActif } from "@/lib/paiement";
import { prevenirClientRdv } from "@/lib/notificationsRdv";
import { publierReservation } from "@/lib/alertes";
import { attribuerAutomatiquement } from "@/lib/attribution";

const MAX_DEMANDES_EN_ATTENTE = 3;
const HORS_ZONE = "Nous n'intervenons pas encore à cette adresse.";

function texte(valeur: unknown, max = 120) {
  return typeof valeur === "string" ? valeur.trim().slice(0, max) : "";
}

class Refus extends Error {
  constructor(
    message: string,
    readonly statut: number
  ) {
    super(message);
  }
}

// Réservation en ligne (parcours de la page d'accueil). Réutilise le
// système existant : fiche client (src/lib/clients.ts), RDV créé EN_ATTENTE
// avec prix et acompte recalculés côté serveur (src/lib/rendezVous.ts), SMS
// de confirmation (src/lib/sms.ts). Avec Stripe configuré, l'acompte est
// payé avant toute confirmation (src/lib/paiement.ts). L'opérateur est
// ensuite affecté depuis le back-office.
//
// `compte` : réservation faite depuis l'application par un particulier
// connecté. Ses coordonnées viennent de son compte, jamais de la requête.
export type ReponseReservation = { statut: number; corps: Record<string, unknown> };

const reponse = (corps: Record<string, unknown>, options?: { status: number }): ReponseReservation => ({ statut: options?.status ?? 200, corps });

export async function reserverEnLigne(
  body: Record<string, unknown>,
  origine: string,
  compte: CompteClient | null = null
): Promise<ReponseReservation> {
   const pack = await packAvecTarifs(texte(body.packId));
   if (!pack || !pack.actif) return reponse({ error: "Prestation inconnue" }, { status: 400 });

  const categorie = texte(body.categorie) as CategorieVehicule;
  if (!CATEGORIES_VEHICULE.includes(categorie) || !pack.tarifs.some((t) => t.categorie === categorie)) {
    return reponse({ error: "Catégorie de véhicule non proposée pour cette prestation" }, { status: 400});
  }

   // Une option à l'unité (ex. par siège) est répétée selon la quantité ;
   // validité et quantités sont vérifiées par le calcul du prix.
   const brutes: unknown[] = Array.isArray(body.optionIds) ? body.optionIds.slice(0, 50) : [];
   const optionIds = brutes.filter((id): id is string => typeof id === "string");

  await libererReservationsExpirees();
  const jour = texte(body.jour, 10);
  const heure = texte(body.heure, 5);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(jour) || !/^\d{2}:\d{2}$/.test(heure)) {
    return reponse({ error: "Ce créneau n'est plus disponible, choisissez-en un autre." }, { status: 409 });
  }

  const prenom = compte?.prenom ?? texte(body.prenom, 60);
  const nom = compte?.nom ?? texte(body.nom, 60);
  const telephone = compte?.telephone ?? texte(body.telephone, 20);
  // Une adresse mal tapée enverrait confirmation et lien de suivi dans le vide.
  const saisie = compte ? null : lireEmailSaisi(body.email);
  if (saisie && !saisie.ok) return reponse({ error: saisie.erreur }, { status: 400 });
  const email = compte?.email ?? (saisie?.ok ? saisie.email : null);
  const adresse = texte(body.adresse, 160);
  const ville = texte(body.ville, 80);
  if (!prenom || !nom || !adresse || !ville || telephone.replace(/\D/g, "").length < 10) {
    return reponse({ error: "Merci de compléter vos coordonnées et l'adresse d'intervention." }, { status: 400 });
  }

  const chiffres = chiffresTelephone(telephone);
  const demandes = await db.rendezVous.findMany({
    where: { statut: "EN_ATTENTE", dateHeure: { gt: new Date() }, client: { telephone: { contains: chiffres.slice(-4) } } },
    include: { client: true },
  });
  if (demandes.filter((r) => chiffresTelephone(r.client.telephone) === chiffres).length >= MAX_DEMANDES_EN_ATTENTE) {
    return reponse(
      { error: "Vous avez déjà plusieurs réservations en attente. Nous vous recontactons très vite." },
      { status: 429 }
    );
  }

  // Supplément de route, recalculé ici à partir de l'adresse : le montant
  // affiché pendant la réservation n'est qu'un affichage, et un client ne
  // décide pas de ses propres frais de déplacement.
  //
  // Hors barème : on refuse plutôt que de facturer un déplacement gratuit à
  // l'autre bout du département. Géocodage ou itinéraire indisponible : on
  // laisse passer sans frais — un service tiers en panne ne doit pas bloquer
  // une réservation — et on l'inscrit à l'historique pour que le back-office
  // le voie.
  const codePostal = texte(body.codePostal, 10) || null;
  let fraisDeplacement = 0;
  let distanceKm: number | null = null;
  let noteDeplacement: string | null = null;
  let secteurReseauId: string | undefined;
  const point = await geocoderDansLaZone(adresse, ville, codePostal);
  if (point) {
    const deplacement = await deplacementPourAdresse(point.latitude, point.longitude);
    secteurReseauId = deplacement.secteurReseauId;
    if (deplacement.horsBareme) return reponse({ error: HORS_ZONE }, { status: 422 });
    if (deplacement.distanceKm === null) {
      noteDeplacement = "Frais de déplacement non calculés : itinéraire indisponible à la réservation.";
    } else {
      distanceKm = deplacement.distanceKm;
      fraisDeplacement = deplacement.frais ?? 0;
    }
  } else if ((await distanceHorsDePortee(adresse, ville, codePostal)) !== null) {
    return reponse({ error: HORS_ZONE }, { status: 422 });
  } else {
    noteDeplacement = "Frais de déplacement non calculés : adresse non reconnue par la Base Adresse Nationale.";
  }

  // Vérification du créneau et création dans une même transaction, sous un
  // verrou par journée : deux clients ne peuvent pas prendre le même
  // créneau en même temps.
  let rdv;
  try {
    rdv = await db.$transaction(
      async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`reservation:${jour}`}))`;
        if (!(await creneauxDisponibles(jour, pack.dureeMinMinutes, tx, { secteurReseauId })).includes(heure)) {
          throw new Refus("Ce créneau n'est plus disponible, choisissez-en un autre.", 409);
        }
        const saisie = {
            prenom,
            nom,
            telephone,
            email,
            adresse: { adresse, ville, codePostal },
            vehicule: { categorie, marque: texte(body.marque, 40) || null, modele: texte(body.modele, 40) || null},
        };
        // Un compte réserve sur SA fiche. Le téléphone qu'il déclare n'est pas
        // prouvé : s'en servir pour retrouver une fiche le ferait entrer dans
        // celle de quelqu'un d'autre.
        const { adresseId, vehiculeId } = compte
          ? await ajouterALaFiche(await ficheDuCompte(compte, tx), saisie, tx)
          : await trouverOuCreerClient(saisie, tx);
        const client = await tx.adresse.findUniqueOrThrow({ where: { id: adresseId }, select: { clientId: true }});
        const secteur = await tx.secteur.findFirst({ where: { reseau: false, ville: { equals: ville, mode: "insensitive" } } });
        let code = null;
        if (compte && texte(body.codePromo, 30)) {
          const verdict = await verifierCode(texte(body.codePromo, 30), compte, tx);
          if (!verdict.ok) throw new Refus(verdict.erreur, 400);
          code = verdict;
        }
        const resultat = await creerRendezVous(
            {
            clientId: client.clientId,
            vehiculeId,
            adresseId,
            packId: pack.id,
            dateHeure: dateLocale(jour, heure),
            secteurId: secteurReseauId ?? secteur?.id ?? null,
            optionIds,
            remisePourcent: code?.pourcent,
            fraisDeplacement,
            distanceKm,
            source: "SITE_CLIENT",
            notes: texte(body.precisions, 500) || null,
            libelle: compte ? "Réservé depuis l'application mobile." : "Réservé en ligne depuis la page d'accueil.",
          },
          tx
        );
        if (!resultat.ok) {
          const message = resultat.erreur.includes("option") ? "Une option n'est plus disponible, merci de revoirvotre sélection." : resultat.erreur;
          throw new Refus(message, 400);
        }
        if (compte) {
          await tx.rendezVous.update({ where: { id: resultat.valeur.id }, data: { reserveParId: compte.id, codePromo: code?.code ?? null } });
          resultat.valeur.reserveParId = compte.id;
        }
        return resultat.valeur;
      },
      { timeout: 15000 }
    );
  } catch (e) {
    if (e instanceof Refus) return reponse({ error: e.message }, { status: e.statut });
    throw e;
  }
  await journaliser({
    acteur: compte ? { sub: compte.id, email: compte.email } : "client",
    action: "RESERVATION_EN_LIGNE",
    entite: "RendezVous",
    entiteId: rdv.id,
    details: { prixTotal: rdv.prixTotal, fraisDeplacement, distanceKm },
  });
  if (noteDeplacement) await historiserRdv(rdv, noteDeplacement);

  // Attribution immédiate à l'opérateur dont le secteur couvre l'adresse.
  // Hors de la transaction : elle envoie SMS et e-mails, qui n'ont rien à
  // faire sous un verrou de créneau.
  // Avec un acompte bloqué, c'est l'acceptation d'un laveur qui décide.
  if (!paiementEnLigneActif()) {
    await attribuerAutomatiquement(rdv).catch((e) => console.error("Attribution automatique impossible", e));
  }

  const lignesOptions = await db.rendezVousOption.findMany({ where: { rendezVousId: rdv.id }, include: { option:true } });
  const options = lignesOptions.map((l) => (l.quantite > 1 ? `${l.option.nom} × ${l.quantite}` : l.option.nom));
  const confirmation = {
    reference: rdv.id.replace(/[^a-z0-9]/gi, "").slice(-6).toUpperCase(),
    prestation: titrePrestation(pack.id, pack.nom),
    options,
    categorie,
    quand: libelleDateHeure(rdv.dateHeure),
    adresse: `${adresse}, ${ville}`,
    prixTotal: rdv.prixTotal,
    acompte: rdv.acompte,
    fraisDeplacement: rdv.fraisDeplacement,
    distanceKm: rdv.distanceKm,
  };

   // Paiement Stripe : le RDV bloque le créneau et le client part payer
   // l'acompte. Rien n'est confirmé avant la validation de Stripe.
   if (paiementEnLigneActif()) {
     try {
       const session = await creerSessionPaiement({
         rdv,
         email,
         origine,
         // L'application reprend la main après Stripe par cette page.
         ...(compte
           ? {
               retour: {
                 reussi: `${origine}/application/retour?etat=reussi&rdv=${rdv.id}`,
                 annule: `${origine}/application/retour?etat=annule&rdv=${rdv.id}`,
               },
             }
           : {}),
         metadonnees: {
           rdvId: rdv.id,
           reference: confirmation.reference,
           prestation: confirmation.prestation,
           options: options.join(" + "),
           quand: confirmation.quand,
           adresse: confirmation.adresse,
           prixTotal: String(rdv.prixTotal),
           acompte: String(rdv.acompte),
           prenom,
           packId: pack.id,
         },
       });
       return reponse({ paiement: { url: session.url }, ...(compte ? { id: rdv.id } : {}) }, { status: 201 });
     } catch (e) {
       console.error("Stripe : création de la session de paiement impossible", e);
       await libererReservation(rdv.id, "Paiement indisponible (Stripe) : réservation annulée.");
       return reponse(
         { error: "Le paiement sécurisé est momentanément indisponible. Réessayez dans quelques minutes." },
         { status: 502 }
       );
     }
   }

   // Sans Stripe configuré : réservation enregistrée sans paiement en ligne.
   const sms = await smsAuClient(rdv, await MODELES_SMS.confirmationClient(rdv), "CONFIRMATION_RDV", "site");
   // L'e-mail double le SMS : il porte l'adresse, le détail du prix et le lien
   // de suivi, qu'un message de 160 caractères ne peut pas contenir. Son échec
   // n'empêche pas la réservation, déjà enregistrée.
   await emailConfirmationReservation(rdv);
   // Avis à l'entreprise : sans lui, une réservation prise la nuit n'est vue
   // qu'à l'ouverture du back-office. Son échec ne remet rien en cause.
   await emailNouvelleReservation(rdv).catch((e) => console.error("Avis de réservation non envoyé", e));
   await prevenirClientRdv(rdv, "CONFIRME");
   await publierReservation(rdv);
  return reponse({ ...confirmation, ...(compte ? { id: rdv.id } : {}), paye: false, smsEnvoye: sms?.statut === "ENVOYE" }, { status: 201});
}

