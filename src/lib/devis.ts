// Pipeline commercial (générateur de devis) : transitions serveur, comme
// src/lib/workflow.ts pour le RDV. Le prix est établi par `preparerDevis` à la
// création et à la reprise, puis reste figé jusqu'à conversion en RDV.
import { secteurReseau } from "@/lib/reseau";
import { annoncerDevis } from "@/lib/notificationsRdv";
import type { Devis } from "@/lib/types";
import { photosInitiales } from "@/lib/types";
import { emailDevis, emailDevisAccepte, type ResultatEmail } from "@/lib/email";
import { db, genToken, historiserDevis, premierEvenement, versDevis, type Tx } from "@/lib/db";
import { geocoderDansLaZone } from "@/lib/zone";
import { creneauxDisponibles } from "@/lib/disponibilites";
import { attribuerNumero } from "@/lib/workflow";
import { packAvecTarifs } from "@/lib/queries";
import { calculerPrix, TAUX_ACOMPTE } from "@/lib/rendezVous";
import { CATEGORIES_VEHICULE } from "@/lib/clients";
import { lireLignes, totauxDevis } from "@/lib/devisSociete";
import { Prisma } from "@/generated/prisma/client";
import { dateParis } from "@/lib/heure";
import { heureParis, jourParis } from "@/lib/heure";

export type ResultatDevis = { ok: true } | { ok: false; error: string };

/**
 * Un devis peut être enregistré comme envoyé alors que l'e-mail n'est pas
 * parti (adresse manquante, expéditeur refusé par Brevo). Les deux faits
 * sont distincts et remontent séparément : « envoyé » sans destinataire
 * joignable est ce qui fait perdre une affaire sans le savoir.
 */
export type ResultatEnvoiDevis =
  | { ok: true; envoi: ResultatEmail }
  | { ok: false; error: string };

async function enregistrer(devis: Devis, tx: Tx = db) {
  await tx.devis.update({
    where: { id: devis.id },
    data: {
      statut: devis.statut,
      numeroDevis: devis.numeroDevis,
      envoyeAt: devis.envoyeAt,
      consulteAt: devis.consulteAt,
      accepteAt: devis.accepteAt,
      acomptePayeAt: devis.acomptePayeAt,
      rendezVousId: devis.rendezVousId,
    },
  });
}

export async function trouverDevis(id: string) {
  const ligne = await db.devis.findUnique({ where: { id } });
  return ligne ? versDevis(ligne) : null;
}

export async function devisParToken(token: string) {
  const ligne = await db.devis.findUnique({ where: { token } });
  return ligne ? versDevis(ligne) : null;
}

export async function envoyerDevis(devis: Devis): Promise<ResultatEnvoiDevis> {
  if (devis.statut !== "BROUILLON") return { ok: false, error: "Le devis a déjà été envoyé." };

  /*
   * Le numéro est attribué ici et non à la création : un brouillon jamais
   * envoyé consommerait un numéro, et la séquence des devis doit être
   * continue au même titre que celle des factures.
   *
   * Attribution et enregistrement dans la même transaction : si l'écriture
   * échoue, l'incrément est annulé avec elle.
   */
  devis.statut = "ENVOYE";
  devis.envoyeAt = new Date();
  await db.$transaction(async (tx) => {
    if (!devis.numeroDevis) devis.numeroDevis = await attribuerNumero(tx, "DEVIS");
    await enregistrer(devis, tx);
  });

  const courriel = await emailDevis(devis);
  await historiserDevis(
    devis,
    courriel.envoye
      ? `Devis envoyé par e-mail à ${devis.emailClient}.`
      : `Devis marqué envoyé, mais e-mail non transmis (${courriel.erreur}).`,
  );
  return { ok: true, envoi: courriel };
}

/**
 * Renvoie l'e-mail d'un devis déjà marqué envoyé, sans toucher à son statut.
 * Sans cela un envoi échoué était définitif : le devis quittait l'état
 * brouillon, et envoyerDevis refusait ensuite de le reprendre.
 */
export async function renvoyerDevis(devis: Devis): Promise<ResultatEnvoiDevis> {
  if (devis.statut === "BROUILLON") return { ok: false, error: "Ce devis n'a pas encore été envoyé." };
  if (!devis.emailClient) return { ok: false, error: "Ce devis n'a pas d'adresse e-mail." };

  const courriel = await emailDevis(devis);
  await historiserDevis(
    devis,
    courriel.envoye
      ? `Devis renvoyé par e-mail à ${devis.emailClient}.`
      : `Renvoi par e-mail à ${devis.emailClient} en échec (${courriel.erreur}).`,
  );
  return { ok: true, envoi: courriel };
}

export async function marquerDevisConsulte(devis: Devis) {
  if (devis.statut === "ENVOYE") {
    devis.statut = "CONSULTE";
    devis.consulteAt = new Date();
    await enregistrer(devis);
    await historiserDevis(devis, "Devis consulté par le client.");
  }
}

export async function accepterDevis(devis: Devis): Promise<ResultatDevis> {
  if (devis.statut !== "ENVOYE" && devis.statut !== "CONSULTE") {
    return { ok: false, error: "Ce devis ne peut plus être accepté." };
  }
  devis.statut = "ACCEPTE";
  devis.accepteAt = new Date();
  await enregistrer(devis);
  await historiserDevis(devis, "Devis accepté par le client.");
  // L'entreprise est prévenue : l'acceptation ne se lisait jusqu'ici que
  // dans le journal d'audit. Son échec ne remet pas l'acceptation en cause,
  // qui est un acte du client.
  await emailDevisAccepte(devis).catch((e) => console.error("Avis d'acceptation non envoyé", e));
  await annoncerDevis(devis, false);
  return { ok: true };
}

function diviserNom(nomComplet: string): { prenom: string; nom: string } {
  const parts = nomComplet.trim().split(/\s+/);
  if (parts.length === 1) return { prenom: parts[0], nom: "" };
  return { prenom: parts[0], nom: parts.slice(1).join(" ") };
}

// Conversion devis → RDV : crée les fiches Client/Adresse/Véhicule à partir
// des informations du prospect, puis un RendezVous avec le prix figé au
// moment du devis, le tout dans une transaction. L'opérateur est ensuite
// choisi via le moteur d'affectation, comme pour tout autre RDV.
/**
 * Résout le créneau proposé dans un devis, en le confrontant aux
 * disponibilités réelles.
 *
 * Vit ici plutôt que dans la route : la route ne peut pas être exercée par
 * les tests (`cookies()` exige un contexte de requête), et une règle qui
 * engage par écrit vis-à-vis d'un client doit être couverte.
 *
 * Un devis sans créneau est permis — on chiffre parfois avant de savoir
 * quand. Mais un créneau à moitié renseigné est une erreur de saisie.
 */
export async function resoudreCreneauSouhaite(
  packId: string,
  jour: unknown,
  heure: unknown,
  secteurReseauId?: string
): Promise<
  | { ok: true; dateHeure: Date | null }
  | { ok: false; error: string; statut: 400 | 409; creneaux?: string[] }
> {
  const j = typeof jour === "string" ? jour : "";
  const h = typeof heure === "string" ? heure : "";
  if (!j && !h) return { ok: true, dateHeure: null };
  if (!j || !h) {
    return { ok: false, error: "jour et heure doivent être fournis ensemble", statut: 400 };
  }

  const pack = await packAvecTarifs(packId);
  if (!pack) return { ok: false, error: "prestation inconnue", statut: 400 };

  const libres = await creneauxDisponibles(j, pack.dureeMinMinutes, undefined, { secteurReseauId });
  if (!libres.includes(h)) {
    // Les créneaux encore libres accompagnent le refus : le commercial en
    // choisit un autre sans recharger la page.
    return { ok: false, error: "Ce créneau vient d'être pris. Choisissez-en un autre.", statut: 409, creneaux: libres };
  }

  const dateHeure = dateParis(j, h);
  if (Number.isNaN(dateHeure.getTime())) {
    return { ok: false, error: "créneau invalide", statut: 400 };
  }
  return { ok: true, dateHeure };
}

/** Champs d'un devis vérifiés et chiffrés, prêts à écrire en base. */
export type DevisPrepare =
  | { ok: true; donnees: Omit<Prisma.DevisUncheckedCreateInput, "token" | "creeParUtilisateurId" | "historique"> }
  | { ok: false; error: string; statut: 400 | 409; creneaux?: string[] };

const arrondi = (v: number) => Math.round(v * 100) / 100;

/**
 * Lit et chiffre un devis, à la création comme à la reprise.
 *
 * Deux formes. Le devis d'une prestation part du tarif plein : une promotion
 * n'y descend pas seule, mais la direction peut fixer le prix exact
 * (`prixNegocie`), y compris celui de la promotion que l'écran lui montre. Le
 * devis de société additionne ses lignes libres, hors taxes, sur sa durée.
 */
export async function preparerDevis(body: Record<string, unknown>): Promise<DevisPrepare> {
  const refuser = (error: string): DevisPrepare => ({ ok: false, error, statut: 400 });
  const societe = body.lignes != null;
  const requis = ["typeClient", "nomClient", "telephoneClient", "adresse", "ville", ...(societe ? [] : ["categorieVehicule", "packId"])];
  for (const champ of requis) if (!body[champ]) return refuser(`${champ} requis`);
  if (body.typeClient !== "PARTICULIER" && body.typeClient !== "PRO") return refuser("typeClient invalide");

  const commun = {
    typeClient: body.typeClient,
    nomClient: String(body.nomClient),
    telephoneClient: String(body.telephoneClient),
    emailClient: body.emailClient ? String(body.emailClient) : null,
    raisonSociale: body.typeClient === "PRO" && body.raisonSociale ? String(body.raisonSociale) : null,
    adresse: String(body.adresse),
    ville: String(body.ville),
    codePostal: body.codePostal ? String(body.codePostal).trim().slice(0, 10) : null,
    vehiculeDescription: body.vehiculeDescription ? String(body.vehiculeDescription) : "",
    precisions: typeof body.precisions === "string" && body.precisions.trim() ? body.precisions.trim().slice(0, 1000) : null,
  } as const;

  if (societe) {
    if (body.typeClient !== "PRO") return refuser("Un devis sur plusieurs passages s'adresse à une société.");
    const lu = lireLignes(body.lignes, body.dureeMois);
    if (!lu.ok) return refuser(lu.error);
    return {
      ok: true,
      donnees: {
        ...commun,
        lignes: lu.lignes,
        dureeMois: lu.dureeMois,
        packId: null,
        categorieVehicule: null,
        optionIds: [],
        dateHeureSouhaitee: null,
        prixNegocie: null,
        remisePourcent: 0,
        fraisDeplacement: 0,
        // Les passages se facturent un à un : rien n'est demandé d'avance.
        avecAcompte: false,
        acompte: 0,
        prixTotal: totauxDevis(lu.lignes, lu.dureeMois).ttc,
      },
    };
  }

  const categorie = CATEGORIES_VEHICULE.find((c) => c === body.categorieVehicule);
  if (!categorie) return refuser("catégorie de véhicule invalide");
  const packId = String(body.packId);
  const optionIds = Array.isArray(body.optionIds) ? body.optionIds.filter((id): id is string => typeof id === "string") : [];
  const prix = await calculerPrix(packId, categorie, optionIds);
  if (!prix.ok) return refuser(prix.erreur);

  const fraisDeplacement = arrondi(Math.max(0, Number(body.fraisDeplacement) || 0));
  const prixNegocie = body.prixNegocie == null || body.prixNegocie === "" ? null : Number(body.prixNegocie);
  if (prixNegocie != null) {
    const plancher = arrondi(prix.valeur.lignes.reduce((t, l) => t + l.prixUnitaire * l.quantite, 0) + fraisDeplacement);
    if (!Number.isFinite(prixNegocie) || prixNegocie < 0) return refuser("Prix invalide.");
    // Les lignes de la facture doivent s'additionner jusqu'au total annoncé.
    if (prixNegocie < plancher) {
      return refuser(`Le prix doit couvrir au moins les options et le déplacement, soit ${plancher.toFixed(2).replace(".", ",")} €.`);
    }
  }
  const remisePourcent = prixNegocie != null ? 0 : Math.min(100, Math.max(0, Number(body.remisePourcent) || 0));

  // Le créneau est confronté aux disponibilités réelles : le navigateur a pu
  // afficher une liste vieille de plusieurs minutes.
  const creneau = await resoudreCreneauSouhaite(packId, body.jour, body.heure);
  if (!creneau.ok) return creneau;

  const prixTotal = arrondi(prixNegocie ?? prix.valeur.prixPlein * (1 - remisePourcent / 100) + fraisDeplacement);
  const avecAcompte = body.avecAcompte !== false;
  return {
    ok: true,
    donnees: {
      ...commun,
      lignes: Prisma.DbNull,
      dureeMois: null,
      packId,
      categorieVehicule: categorie,
      optionIds,
      dateHeureSouhaitee: creneau.dateHeure,
      prixNegocie: prixNegocie == null ? null : arrondi(prixNegocie),
      remisePourcent,
      fraisDeplacement,
      avecAcompte,
      prixTotal,
      acompte: avecAcompte ? arrondi(prixTotal * TAUX_ACOMPTE) : 0,
    },
  };
}

export const detailsJournal = (d: Extract<DevisPrepare, { ok: true }>["donnees"]) => ({
  prixTotal: Number(d.prixTotal),
  acompte: Number(d.acompte),
  remisePourcent: Number(d.remisePourcent),
  fraisDeplacement: Number(d.fraisDeplacement),
  prixFixe: d.prixNegocie != null,
  dureeMois: d.dureeMois ?? null,
});

/** Accepté et acompte réglé, ou accepté sans qu'aucun acompte soit demandé. */
export const pretPourRdv = (d: Pick<Devis, "statut" | "avecAcompte" | "lignes">) =>
  !d.lignes && (d.statut === "ACOMPTE_PAYE" || (d.statut === "ACCEPTE" && !d.avecAcompte));

/** Levée dans la transaction de conversion : le créneau n'est plus libre. */
class CreneauIndisponible extends Error {}

export async function convertirDevisEnRdv(devis: Devis, dateHeure: Date): Promise<{ ok: true; rendezVousId: string } | { ok: false; error: string }> {
  const { packId, categorieVehicule } = devis;
  if (!packId || !categorieVehicule) return { ok: false, error: "Ce devis couvre plusieurs passages : créez le contrat de la société." };
  if (!pretPourRdv(devis)) {
    return { ok: false, error: devis.avecAcompte ? "L'acompte doit être payé avant de créer le rendez-vous." : "Le client doit d'abord accepter le devis." };
  }
  const acompteRegle = devis.avecAcompte ? "acompte déjà payé" : "sans acompte";
  if (Number.isNaN(dateHeure.getTime())) return { ok: false, error: "Date invalide." };

   const { prenom, nom } = diviserNom(devis.nomClient);
    // Géocodage avant la transaction : c'est un appel réseau, et sans
    // coordonnées le rendez-vous créé serait inaffectable.
    const point = await geocoderDansLaZone(devis.adresse, devis.ville, devis.codePostal);
    const secteurReseauId = point ? (await secteurReseau(point.latitude, point.longitude))?.id : undefined;
    const rendezVousId = await db.$transaction(async (tx) => {
      const pack = await tx.pack.findUniqueOrThrow({ where: { id: packId } });

      /*
       * Le créneau est vérifié ici, et pas seulement à la saisie : rien ne
       * l'avait réservé. Un devis peut proposer une heure qu'une
       * réservation en ligne a prise entre-temps, et la conversion créait
       * alors un second rendez-vous sur le même créneau, sans un mot.
       *
       * Même garde que la réservation publique : un verrou consultatif sur
       * la journée, pour que deux conversions simultanées ne passent pas
       * toutes les deux le contrôle.
       */
      const jour = jourParis(dateHeure);
      const heure = heureParis(dateHeure);
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`reservation:${jour}`}))`;
      if (!(await creneauxDisponibles(jour, pack.dureeMinMinutes, tx, { secteurReseauId })).includes(heure)) {
        throw new CreneauIndisponible();
      }
      const options = await tx.option.findMany({ where: { id: { in: devis.optionIds } } });
      const client = await tx.client.create({
        data: {
          prenom,
          nom,
          telephone: devis.telephoneClient,
          email: devis.emailClient,
          adresses: {
            create: {
              libelle: devis.raisonSociale,
              adresse: devis.adresse,
              ville: devis.ville,
              codePostal: devis.codePostal,
              latitude: point?.latitude ?? null,
              longitude: point?.longitude ?? null,
            },
          },
          vehicules: { create: { categorie: categorieVehicule, marque: devis.vehiculeDescription || null } },
        },
        include: { adresses: true, vehicules: true },
      });
      const rdv = await tx.rendezVous.create({
        data: {
          clientId: client.id,
          vehiculeId: client.vehicules[0].id,
          adresseId: client.adresses[0].id,
          secteurId: secteurReseauId,
          packId,
          categorieVehicule,
          dateHeure,
          dureeMinutes: pack.dureeMinMinutes,
          prixTotal: devis.prixTotal,
          acompte: devis.acompte,
          // Le supplément de route est figé au devis : la facture doit
          // pouvoir en faire une ligne, pas le noyer dans le total.
          fraisDeplacement: devis.fraisDeplacement,
          source: "DEVIS",
          notes: `Converti depuis le devis ${devis.id} (${acompteRegle}).`,
          suiviToken: genToken(),
          photosAvant: photosInitiales(),
          photosApres: photosInitiales(),
          historique: premierEvenement(
            point
              ? `Rendez-vous créé depuis le devis accepté (${acompteRegle}).`
              : `Rendez-vous créé depuis le devis accepté (${acompteRegle}). Adresse non reconnue : à vérifier avant d'affecter un opérateur.`
          ),
          options: { create: options.map((o) => ({ optionId: o.id, prixUnitaire: o.prix })) },
        },
      });
      devis.statut = "RDV_CREE";
      devis.rendezVousId = rdv.id;
      await tx.devis.update({ where: { id: devis.id }, data: { statut: "RDV_CREE", rendezVousId: rdv.id } });
      await historiserDevis(devis, "Rendez-vous créé — prêt pour affectation d'un opérateur.", tx);
      return rdv.id;
    }).catch((e) => {
      // Un créneau pris entre-temps n'est pas une panne : il se dit, pour
      // que la direction en choisisse un autre au lieu de voir une erreur.
      if (e instanceof CreneauIndisponible) return null;
      throw e;
    });

    if (rendezVousId === null) {
      return { ok: false, error: "Ce créneau n'est plus disponible, choisissez-en un autre." };
    }
    return { ok: true, rendezVousId };
}

