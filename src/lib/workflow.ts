// Moteur de transitions du workflow verrouillé opérateur (arrivée → contrôle
// signé → photos avant → lavage → photos après → signature de fin →
// paiement → clôture). Toute la logique GPS/photos/signature/SMS est
// SIMULÉE côté client (voir composants dans src/app/operateur et
// src/app/suivi) : ce module ne fait que valider et appliquer les
// transitions d'état côté serveur, seule source de vérité pour le statut
// d'un rendez-vous — jamais un statut envoyé "tel quel" par le client.
import type { ModePaiement, PhotoPrestation, RendezVous } from "@/lib/types";
import { db, enregistrerRdv, historiserRdv, versRdv, type Tx } from "@/lib/db";
import { figerCommission } from "@/lib/commission";
import { emetteurLicencie } from "@/lib/emetteur";
import { composantesParis, jourParis } from "@/lib/heure";
import { dateEcheance } from "@/lib/pro";

export type ActionWorkflow =
  | { type: "DEMARRER_ROUTE" }
  | { type: "CONFIRMER_ARRIVEE" }
  | { type: "SIGNATURE_CONTROLE"; dataUrl: string; degats?: string[] }
  | { type: "PASSER_PHOTOS_AVANT" }
  | { type: "PHOTO_AVANT"; cle: string; chemin?: string; libelle?: string }
  | { type: "PASSER_LAVAGE" }
  | { type: "TERMINER_LAVAGE" }
  | { type: "PHOTO_APRES"; cle: string; chemin?: string; libelle?: string }
  | { type: "ETIQUETER_PHOTO"; etape: "avant" | "apres"; cle: string; libelle: string }
  | { type: "SUPPRIMER_PHOTO"; etape: "avant" | "apres"; cle: string }
  | { type: "SIGNATURE_FIN"; dataUrl: string }
  | { type: "PASSER_PAIEMENT" }
  | { type: "CHOISIR_MODE_PAIEMENT"; mode: ModePaiement }
  | { type: "ENVOYER_LIEN_PAIEMENT" }
  | { type: "CONFIRMER_PAIEMENT" }
  | { type: "TERMINER_PRESTATION" };

/**
 * `facturer` : la transition a clôturé le dossier et un numéro de facture
 * reste à attribuer. Il ne l'est pas dans la transition elle-même, qui est
 * synchrone et sans accès à la base — allouer un numéro de séquence demande
 * une transaction, sous peine de laisser un trou quand l'enregistrement
 * échoue ensuite.
 */
export type ResultatWorkflow =
  | { ok: true; facturer?: boolean; cloture?: boolean }
  | { ok: false; error: string };

/**
 * Les séries numérotées, chacune continue et indépendante.
 *
 * Particuliers et professionnels sont deux séries distinctes, décidé par
 * la direction le 14 décembre 2026 : la gestion des deux clientèles est
 * séparée, et le code général des impôts admet plusieurs séries dès lors
 * que chacune est chronologique et sans trou. La série professionnelle
 * part donc de 1, puisque aucune facture pro n'a encore été émise.
 *
 * Le préfixe des factures aux particuliers passe de `XD` à `FACT` à la
 * même date. Le compteur, lui, n'est PAS remis à zéro : les factures
 * émises depuis le 2 décembre 2026 continuent d'avancer dans la même
 * suite. Un préfixe change de nom, une séquence ne se rejoue pas.
 */
export const SERIES = {
  FACTURE: { prefixe: "FACT", serie: "FACTURE" },
  FACTURE_PRO: { prefixe: "PRO", serie: "FACTURE_PRO" },
  AVOIR: { prefixe: "AV", serie: "AVOIR" },
  DEVIS: { prefixe: "DV", serie: "DEVIS" },
  RESEAU: { prefixe: "RES", serie: "RESEAU" },
} as const;

export type Serie = keyof typeof SERIES;

/**
 * Attribue le prochain numéro d'une série, pour l'année en cours.
 *
 * Les numéros de facture étaient dérivés de l'identifiant du rendez-vous
 * (`XD-2026-A3F9C1`) : lisibles et uniques, mais sans ordre. L'article
 * 242 nonies A du CGI impose une séquence chronologique continue — c'est
 * la première chose qu'un contrôle vérifie.
 *
 * L'incrément et la lecture sont une seule instruction atomique, et elle
 * s'exécute dans la transaction de l'appelant : deux attributions
 * simultanées obtiennent deux numéros distincts, et un échec
 * d'enregistrement annule l'incrément plutôt que de laisser un trou.
 *
 * Les séries ne se mélangent pas : un avoir glissé dans la suite des
 * factures y créerait un numéro ne correspondant à aucune vente.
 */
export async function attribuerNumero(
  tx: Tx,
  serie: Serie = "FACTURE",
  maintenant = new Date()
): Promise<string> {
  const { prefixe, serie: cle } = SERIES[serie];
  return suivant(tx, prefixe, cle, maintenant);
}

/** Chaque licencié est un vendeur à part : sa suite de numéros n'appartient qu'à lui. */
export const attribuerNumeroLicencie = (tx: Tx, numero: number, avoir = false) => {
  const prefixe = `L${String(numero).padStart(3, "0")}${avoir ? "-AV" : ""}`;
  return suivant(tx, prefixe, `LICENCIE_${numero}${avoir ? "_AVOIR" : ""}`);
};

async function suivant(tx: Tx, prefixe: string, cle: string, maintenant = new Date()): Promise<string> {
  const annee = composantesParis(maintenant).annee;
  const [ligne] = await tx.$queryRaw<{ dernier: number }[]>`
    INSERT INTO "Compteur" ("serie", "annee", "dernier") VALUES (${cle}, ${annee}, 1)
    ON CONFLICT ("serie", "annee") DO UPDATE SET "dernier" = "Compteur"."dernier" + 1
    RETURNING "dernier"
  `;
  return `${prefixe}-${annee}-${String(ligne.dernier).padStart(4, "0")}`;
}

/**
 * Le numéro de facture, dans la série de la clientèle concernée.
 *
 * C'est le rendez-vous qui tranche : porter une entreprise, c'est être
 * une facture professionnelle. Rien n'est laissé au choix de l'appelant,
 * pour qu'un oubli ne puisse pas glisser une facture pro dans la suite
 * des particuliers.
 */
export const attribuerNumeroFacture = (
  tx: Tx,
  pro: boolean,
  maintenant = new Date()
) => attribuerNumero(tx, pro ? "FACTURE_PRO" : "FACTURE", maintenant);

// Applique l'action au RDV puis l'enregistre (verrou optimiste) et ajoute
// les événements à son historique. Rejette toute action dont la
// précondition d'état n'est pas respectée, pour ne jamais faire confiance
// à l'ordre envoyé par le client.
export async function appliquerActionWorkflow(rdv: RendezVous, action: ActionWorkflow): Promise<ResultatWorkflow>{
  const evenements: string[] = [];
  const resultat = transition(rdv, action, (libelle) => evenements.push(libelle));
  if (!resultat.ok) return resultat;

  // Numéro et enregistrement dans la même transaction : si le verrou
  // optimiste rejette l'écriture, l'incrément du compteur est annulé avec
  // elle. Sans cela, chaque conflit de version créerait un trou dans une
  // séquence qui doit être continue.
  await db.$transaction(async (tx) => {
    if (resultat.facturer && !rdv.numeroFacture) {
      const licencie = rdv.licencieId && !rdv.entrepriseId ? await tx.licencie.findUnique({ where: { id: rdv.licencieId } }) : null;
      rdv.numeroFacture = licencie ? await attribuerNumeroLicencie(tx, licencie.numero) : await attribuerNumeroFacture(tx, Boolean(rdv.entrepriseId));
      if (licencie) await tx.rendezVous.update({ where: { id: rdv.id }, data: { emetteur: emetteurLicencie(licencie) } });
      evenements.push(`Facture ${rdv.numeroFacture} émise.`);
      // Une facture professionnelle vit après son émission : elle a une
      // date limite de règlement, et un état qui en découle.
      if (rdv.contratId) {
        const contrat = await tx.contrat.findUnique({
          where: { id: rdv.contratId },
          select: { echeanceJours: true },
        });
        if (contrat) {
          rdv.dateEcheance = dateEcheance(new Date(), contrat.echeanceJours);
          rdv.statutPaiement = "A_PAYER";
          evenements.push(`Règlement attendu au plus tard le ${jourParis(rdv.dateEcheance)}.`);
        }
      }
    }
    // La commission est figée dès que la prestation est close, qu'elle soit
    // facturée ou non : c'est le taux du jour qui compte, pas celui qu'on
    // appliquera dans six mois.
    if (resultat.cloture && rdv.commissionMontant == null) {
      await figerCommission(rdv, tx);
      evenements.push(
        rdv.commissionMontant
          ? `Commission de licence : ${rdv.commissionMontant} € (${Math.round(Number(rdv.tauxCommission) * 100)} %).`
          : "Aucune commission de licence sur cette prestation."
      );
    }
    await enregistrerRdv(rdv, tx);
  });

  for (const libelle of evenements) await historiserRdv(rdv, libelle);
  return resultat;
}

function transition(rdv: RendezVous, action: ActionWorkflow, historiser: (libelle: string) => void): ResultatWorkflow {
  switch (action.type) {
    case "DEMARRER_ROUTE": {
      if (rdv.statut !== "CONFIRME") return { ok: false, error: "Le RDV doit être confirmé avant de démarrer la route." };
      rdv.statut = "EN_ROUTE";
      rdv.routeDemarreeAt = new Date();
      historiser("Route démarrée (GPS live activé).");
      return { ok: true };
    }

      case "CONFIRMER_ARRIVEE": {
        if (rdv.statut !== "EN_ROUTE") return { ok: false, error: "L'opérateur n'est pas en route." };
        rdv.statut = "CONTROLE";
        historiser("Arrivée confirmée sur place — contrôle du véhicule et du prix.");
        return { ok: true };
      }

      case "SIGNATURE_CONTROLE": {
        if (rdv.statut !== "CONTROLE") return { ok: false, error: "Étape de contrôle non active." };
        if (!action.dataUrl) return { ok: false, error: "Signature manquante." };
        rdv.signatureControleDataUrl = action.dataUrl;
        rdv.signatureControleAt = new Date();
        // Absent : l'appelant ne relève pas les dégâts (espace web). Une
        // liste vide, elle, dit qu'aucun n'a été constaté.
        if (action.degats) {
          rdv.degatsConstates = action.degats;
          historiser(
            action.degats.length > 0
              ? `Dégâts déjà présents : ${action.degats.join(", ")}.`
              : "Aucun dégât constaté à l'arrivée."
          );
        }
        historiser("Signature client — accord sur véhicule/catégorie/prix.");
        return { ok: true };
      }

    case "PASSER_PHOTOS_AVANT": {
      if (rdv.statut !== "CONTROLE") return { ok: false, error: "Étape de contrôle non active." };
      if (!rdv.signatureControleDataUrl) return { ok: false, error: "Signature de contrôle requise avant de continuer." };
      rdv.statut = "PHOTOS_AVANT";
      historiser("Passage aux photos avant prestation.");
      return { ok: true };
    }

      case "PHOTO_AVANT": {
        // Dès l'arrivée : le tour du véhicule se fait avant la signature, et
        // le client voit les clichés s'ajouter en direct.
        if (rdv.statut !== "PHOTOS_AVANT" && rdv.statut !== "CONTROLE") return { ok: false, error: "Étape photos avant non active." };
        // Une photo de plus, pas une case à cocher : la liste est
        // libre, l'étiquette dit ce que montre le cliché.
        const photo: PhotoPrestation = {
          cle: action.cle,
          libelle: action.libelle?.trim().slice(0, 60) || null,
          prisAt: new Date(),
          chemin: action.chemin ?? null,
        };
        rdv.photosAvant = [...rdv.photosAvant, photo];
        historiser(`Photo avant prise (${photo.libelle ?? "sans étiquette"}).`);
        return { ok: true };
      }

      case "ETIQUETER_PHOTO": {
        if (rdv.statut === "TERMINE" || rdv.statut === "ANNULE") {
          return { ok: false, error: "Dossier clôturé." };
        }
        const liste = action.etape === "avant" ? rdv.photosAvant : rdv.photosApres;
        const photo = liste.find((p) => p.cle === action.cle);
        if (!photo) return { ok: false, error: "Photo inconnue." };
        const libelle = action.libelle.trim().slice(0, 60);
        if (libelle.length < 2) return { ok: false, error: "Étiquette trop courte." };
        photo.libelle = libelle;
        historiser(`Photo ${action.etape} renommée « ${libelle} ».`);
        return { ok: true };
      }

      case "SUPPRIMER_PHOTO": {
        // Un cliché raté se retire : l'obliger à rester ferait douter du
        // reste du relevé.
        if (rdv.statut === "TERMINE" || rdv.statut === "ANNULE") {
          return { ok: false, error: "Dossier clôturé." };
        }
        const champ = action.etape === "avant" ? "photosAvant" : "photosApres";
        const avant = rdv[champ].length;
        rdv[champ] = rdv[champ].filter((p) => p.cle !== action.cle);
        if (rdv[champ].length === avant) return { ok: false, error: "Photo inconnue." };
        historiser(`Photo ${action.etape} retirée.`);
        return { ok: true };
      }

    case "PASSER_LAVAGE": {
      if (rdv.statut !== "PHOTOS_AVANT") return { ok: false, error: "Étape photos avant non active." };
      /*
       * Aucune photo n'est exigée pour démarrer.
       *
       * Les quatre clichés obligatoires bloquaient la prestation quand ils
       * étaient impossibles — parking sombre, mains prises, téléphone à
       * plat. Un opérateur bloqué devant un client est un problème plus
       * certain que l'absence de preuve sur un litige éventuel. L'absence
       * est donc consignée, pas interdite.
       */
      if (rdv.photosAvant.length === 0) historiser("Démarrage sans photo avant.");
      rdv.statut = "LAVAGE";
      rdv.lavageDemarreAt = new Date();
      historiser("Prestation démarrée.");
      return { ok: true };
    }

      case "TERMINER_LAVAGE": {
        if (rdv.statut !== "LAVAGE") return { ok: false, error: "La prestation n'est pas en cours." };
        rdv.statut = "PHOTOS_APRES";
        historiser("Prestation terminée — passage aux photos après.");
        return { ok: true };
      }

      case "PHOTO_APRES": {
        if (rdv.statut !== "PHOTOS_APRES") return { ok: false, error: "Étape photos après non active." };
        // Une photo de plus, pas une case à cocher : la liste est
        // libre, l'étiquette dit ce que montre le cliché.
        const photo: PhotoPrestation = {
          cle: action.cle,
          libelle: action.libelle?.trim().slice(0, 60) || null,
          prisAt: new Date(),
          chemin: action.chemin ?? null,
        };
        rdv.photosApres = [...rdv.photosApres, photo];
        historiser(`Photo après prise (${photo.libelle ?? "sans étiquette"}).`);
        return { ok: true };
      }

    case "SIGNATURE_FIN": {
      if (rdv.statut !== "PHOTOS_APRES") return { ok: false, error: "Étape photos après non active." };
      if (rdv.photosApres.length === 0) historiser("Fin de prestation sans photo après.");
      if (!action.dataUrl) return { ok: false, error: "Signature manquante." };
      rdv.signatureFinDataUrl = action.dataUrl;
      rdv.signatureFinAt = new Date();
      historiser("Signature client — fin de prestation.");
      return { ok: true };
    }

      case "PASSER_PAIEMENT": {
        if (rdv.statut !== "PHOTOS_APRES") return { ok: false, error: "Étape photos après non active." };
        if (!rdv.signatureFinDataUrl) return { ok: false, error: "Signature de fin requise avant de continuer." };
        rdv.statut = "PAIEMENT";
        historiser("Passage au paiement.");
        return { ok: true };
      }

      case "CHOISIR_MODE_PAIEMENT": {
        if (rdv.statut !== "PAIEMENT") return { ok: false, error: "Étape de paiement non active." };
        rdv.modePaiement = action.mode;
        historiser(`Mode de paiement choisi : ${action.mode === "CARTE" ? "carte (lien à distance)" : "espèces"}.`);
            return { ok: true };
        }

    case "ENVOYER_LIEN_PAIEMENT": {
      if (rdv.statut !== "PAIEMENT") return { ok: false, error: "Étape de paiement non active." };
      if (rdv.modePaiement !== "CARTE") return { ok: false, error: "Le lien de paiement n'est envoyé qu'en mode carte." };
      rdv.lienPaiementEnvoyeAt = new Date();
      // L'envoi lui-même est fait par la route : créer une session Stripe et
      // expédier deux messages n'a pas sa place dans une transition d'état.
      historiser("Lien de paiement du solde demandé.");
      return { ok: true };
    }

        /*
         * Clôture directe depuis le back-office.
         *
         * Terminer n'est pas encaisser : la prestation est faite, le
         * paiement se valide à part. Le CA réalisé bouge, le CA encaissé
         * attend la confirmation du règlement.
         *
         * Pour un professionnel, c'est différent : il règle par virement à
         * échéance, il n'y a donc rien à encaisser sur place et la facture
         * part dès la fin de la prestation. C'est la seule différence entre
         * les deux parcours le jour J.
         *
         * Elle contourne le relevé de l'application opérateur — photos
         * avant et après, signature du client. Ces pièces protègent en cas
         * de litige, donc leur absence est inscrite à l'historique plutôt
         * que passée sous silence.
         */
        case "TERMINER_PRESTATION": {
          if (rdv.statut === "TERMINE") return { ok: false, error: "Prestation déjà terminée." };
          if (rdv.statut === "ANNULE") return { ok: false, error: "Rendez-vous annulé." };
          const sansReleve = !rdv.signatureFinDataUrl || rdv.photosApres.length === 0;
          rdv.statut = "TERMINE";
          historiser(
            sansReleve
              ? "Prestation terminée depuis le back-office — sans relevé photo ni signature du client."
              : "Prestation terminée depuis le back-office."
          );
          return { ok: true, cloture: true, facturer: !!rdv.entrepriseId };
        }

        case "CONFIRMER_PAIEMENT": {
          // Acceptée aussi sur un dossier déjà terminé : la clôture directe
          // ne réclame pas le paiement, qui se valide ensuite.
          if (rdv.statut !== "PAIEMENT" && rdv.statut !== "TERMINE") {
            return { ok: false, error: "Étape de paiement non active." };
          }
          if (rdv.paiementConfirmeAt) return { ok: false, error: "Paiement déjà confirmé." };
          if (!rdv.modePaiement) return { ok: false, error: "Choisir un mode de paiement." };
          // Aucun lien n'est exigé : une carte peut être encaissée sur place,
          // au terminal ou en Tap to Pay. Exiger l'envoi d'un lien inutile
          // obligeait l'opérateur à en expédier un pour débloquer le bouton.
          rdv.paiementConfirmeAt = new Date();
          rdv.statut = "TERMINE";
          const moyen =
            rdv.modePaiement === "ESPECES"
              ? "en espèces"
              : rdv.lienPaiementEnvoyeAt
                ? "par carte (lien de paiement)"
                : "par carte sur place";
          // Le numéro est attribué par l'appelant, dans une transaction :
          // il n'est donc pas encore connu ici.
          historiser(`Paiement confirmé ${moyen} — dossier clôturé.`);
          return { ok: true, facturer: true, cloture: true };
        }

        default:
          return { ok: false, error: "Action inconnue." };
    }
}

export async function rendezVousParToken(token: string) {
  const ligne = await db.rendezVous.findUnique({ where: { suiviToken: token } });
  return ligne ? versRdv(ligne) : null;
}

