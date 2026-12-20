import { NextResponse } from "next/server";
import { ConflitDeVersion, db } from "@/lib/db";
import { emailFacture, emailFacturePro, emailLienPaiement, emailOperateurEnRoute } from "@/lib/email";
import { notifierEntreprise } from "@/lib/notificationsPro";
import { prevenirClientRdv } from "@/lib/notificationsRdv";
import { jourParis } from "@/lib/heure";
import { rendezVousAvecRelations } from "@/lib/queries";
import { trouverRendezVous } from "@/lib/rendezVous";
import { getSession } from "@/lib/session";
import { appliquerActionWorkflow, type ActionWorkflow } from "@/lib/workflow";
import { creerSessionPaiementSolde, paiementEnLigneActif, soldeDu } from "@/lib/paiement";
import { MODELES_SMS, smsAuClient } from "@/lib/sms";

const MODES_VALIDES = ["CARTE", "ESPECES"];

// Pilotage du workflow verrouillé par l'opérateur assigné (ou le OWNER
// lorsqu'il agit comme opérateur n°1 — lancement solo). L'appartenance du
// RDV à l'appelant est revérifiée ici : le middleware n'autorise que le
// préfixe /api/operateur/ pour le rôle, jamais un RDV en particulier.
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session?.operateurId) {
    return NextResponse.json({ error: "Non authentifié comme opérateur" }, { status: 401 });
  }

   const { id } = await params;
   const rdv = await trouverRendezVous(id);
   if (!rdv) {
     return NextResponse.json({ error: "introuvable" }, { status: 404 });
   }
   if (rdv.operateurId !== session.operateurId) {
     return NextResponse.json({ error: "Ce rendez-vous n'est pas affecté à votre compte." }, { status: 403 });
   }

   const body = await request.json().catch(() => null);
   if (!body || typeof body.type !== "string") {
     return NextResponse.json({ error: "action invalide" }, { status: 400 });
   }

   let action: ActionWorkflow;
   switch (body.type) {
     case "ETIQUETER_PHOTO": {
       // Renommer une photo déjà prise : l'opérateur s'aperçoit souvent
       // après coup que l'étiquette ne décrit pas le bon cliché.
       if (body.etape !== "avant" && body.etape !== "apres") {
         return NextResponse.json({ error: "étape invalide" }, { status: 400 });
       }
       action = {
         type: "ETIQUETER_PHOTO",
         etape: body.etape,
         cle: String(body.cle ?? ""),
         libelle: String(body.libelle ?? ""),
       };
       break;
     }

     case "SUPPRIMER_PHOTO": {
       if (body.etape !== "avant" && body.etape !== "apres") {
         return NextResponse.json({ error: "étape invalide" }, { status: 400 });
       }
       action = { type: "SUPPRIMER_PHOTO", etape: body.etape, cle: String(body.cle ?? "") };
       break;
     }
     case "DEMARRER_ROUTE":
     case "CONFIRMER_ARRIVEE":
     case "PASSER_PHOTOS_AVANT":
     case "PASSER_LAVAGE":
     case "TERMINER_LAVAGE":
     case "PASSER_PAIEMENT":
     case "ENVOYER_LIEN_PAIEMENT":
     case "CONFIRMER_PAIEMENT":
       action = { type: body.type };
       break;
     /*
      * Terminer sans encaisser : le cas d'une prestation faite pour une
      * société. Elle règle par virement à échéance, il n'y a rien à prendre
      * sur place, et la facture part dès que la prestation est finie.
      *
      * Réservée à ce cas : chez un particulier, terminer sans passer par le
      * paiement ferait perdre l'encaissement.
      */
     case "TERMINER_PRESTATION":
       if (!rdv.entrepriseId) {
         return NextResponse.json(
           { error: "Passez par l'étape de paiement : ce rendez-vous s'encaisse sur place." },
           { status: 400 }
         );
       }
       action = { type: "TERMINER_PRESTATION" };
       break;
     case "SIGNATURE_CONTROLE":
     case "SIGNATURE_FIN":
       if (typeof body.dataUrl !== "string" || !body.dataUrl.startsWith("data:image/")) {
         return NextResponse.json({ error: "signature invalide" }, { status: 400 });
       }
       action =
         body.type === "SIGNATURE_CONTROLE" && Array.isArray(body.degats)
           ? {
               type: "SIGNATURE_CONTROLE",
               dataUrl: body.dataUrl,
               degats: body.degats
                 .filter((d: unknown): d is string => typeof d === "string" && d.trim() !== "")
                 .slice(0, 12)
                 .map((d: string) => d.trim().slice(0, 60)),
             }
           : { type: body.type, dataUrl: body.dataUrl };
       break;
        // Les photos passent par la route dédiée, qui dépose d'abord le
        // fichier : cocher une photo sans image n'a plus de sens depuis que
        // la liste est libre.
        case "PHOTO_AVANT":
        case "PHOTO_APRES":
          return NextResponse.json({ error: "Envoyez la photo par /photo." }, { status: 400 });
        case "CHOISIR_MODE_PAIEMENT":
          if (!MODES_VALIDES.includes(body.mode)) {
            return NextResponse.json({ error: "mode de paiement invalide" }, { status: 400 });
          }
          action = { type: body.type, mode: body.mode };
          break;
        default:
          return NextResponse.json({ error: "action inconnue" }, { status: 400 });
    }

    if (action.type === "ENVOYER_LIEN_PAIEMENT" && !paiementEnLigneActif()) {
      return NextResponse.json(
        { error: "Le paiement en ligne n'est pas configuré : encaissez en espèces ou par votre terminal." },
        { status: 503 }
      );
    }
    // Rien n'est parti : le dossier ne doit pas annoncer un lien envoyé.
    const lienPrecedent = rdv.lienPaiementEnvoyeAt ?? null;
    const oublierLien = () =>
      db.rendezVous.update({ where: { id: rdv.id }, data: { lienPaiementEnvoyeAt: lienPrecedent } });

    try {
      const resultat = await appliquerActionWorkflow(rdv, action);
      if (!resultat.ok) {
        return NextResponse.json({ error: resultat.error }, { status: 400 });
      }
      /*
       * La facture part à la clôture, et depuis la route plutôt que depuis le
       * workflow : celui-ci est une transition d'état pure, testée comme telle,
       * et un appel réseau dedans le rendrait lent et faillible. Un échec
       * d'envoi est consigné mais ne défait pas la clôture — le dossier est
       * terminé, la facture numérotée, et le client peut la redemander.
       */
      if (action.type === "CONFIRMER_PAIEMENT" && rdv.statut === "TERMINE") {
        await emailFacture(rdv);
      }
      /*
       * Fin d'une prestation professionnelle : la facture part à l'adresse
       * de facturation de la société, la cloche de son espace s'allume, et
       * les photos après y sont déjà visibles.
       */
      if (action.type === "TERMINER_PRESTATION" && rdv.numeroFacture && rdv.entrepriseId) {
        const entreprise = await db.entreprise.findUnique({
          where: { id: rdv.entrepriseId },
          select: { emailFacturation: true },
        });
        if (entreprise?.emailFacturation) await emailFacturePro(rdv, entreprise.emailFacturation);
        await notifierEntreprise(rdv.entrepriseId, "factures", {
          type: "FACTURE_EMISE",
          titre: `Facture ${rdv.numeroFacture} — prestation terminée`,
          corps: rdv.dateEcheance ? `À régler avant le ${jourParis(rdv.dateEcheance)}.` : null,
          lien: "/espace-pro/factures",
        });
      }
      // Départ de l'opérateur : le client est prévenu et reçoit le lien de
      // suivi au moment où il lui sert, et non des semaines plus tôt dans
      // l'e-mail de confirmation.
      if (action.type === "DEMARRER_ROUTE" && rdv.statut === "EN_ROUTE") {
        await emailOperateurEnRoute(rdv);
      }
      // Les temps forts, sur le téléphone du client. Les étapes
      // intermédiaires se lisent dans le direct : une notification par geste
      // ferait couper le son.
      if (action.type === "DEMARRER_ROUTE") await prevenirClientRdv(rdv, "EN_ROUTE");
      if (action.type === "CONFIRMER_ARRIVEE") await prevenirClientRdv(rdv, "ARRIVE");
      if (action.type === "TERMINER_LAVAGE") await prevenirClientRdv(rdv, "PRET");
      if (action.type === "PASSER_PAIEMENT" && soldeDu(rdv) > 0) await prevenirClientRdv(rdv, "SOLDE", soldeDu(rdv));
      if (action.type === "CONFIRMER_PAIEMENT" && rdv.statut === "TERMINE") await prevenirClientRdv(rdv, "TERMINE");
      /*
       * Les deux moments que la société veut connaître sans appeler : on
       * arrive, et on a commencé. La cloche de son espace suffit — un
       * e-mail par étape finirait en courrier indésirable.
       */
      if (rdv.entrepriseId && (action.type === "DEMARRER_ROUTE" || action.type === "PASSER_LAVAGE")) {
        await notifierEntreprise(rdv.entrepriseId, "planning", {
          type: action.type === "DEMARRER_ROUTE" ? "OPERATEUR_EN_ROUTE" : "PRESTATION_DEMARREE",
          titre:
            action.type === "DEMARRER_ROUTE"
              ? "Notre opérateur est en route"
              : "La prestation a commencé — photos avant disponibles",
          corps: null,
          lien: `/espace-pro/rendez-vous/${rdv.id}`,
        });
      }
      /*
       * Lien de paiement du solde : une vraie session Stripe, envoyée par SMS
       * et par e-mail. Le SMS parce que le client est là, son téléphone à la
       * main ; l'e-mail parce qu'un lien long se clique mal depuis un SMS et
       * qu'il reste retrouvable ensuite.
       *
       * L'échec est renvoyé à l'opérateur : lui dire que le lien est parti
       * alors qu'il ne l'est pas le ferait attendre un paiement qui
       * n'arrivera jamais.
       */
      if (action.type === "ENVOYER_LIEN_PAIEMENT" && rdv.lienPaiementEnvoyeAt) {
        const client = await db.client.findUnique({ where: { id: rdv.clientId } });
        const montant = soldeDu(rdv);
        try {
          const session = await creerSessionPaiementSolde(rdv, new URL(request.url).origin, client?.email ?? null);
          if (!session.url) throw new Error("Stripe n'a pas renvoyé de lien.");
          const sms = await smsAuClient(rdv, await MODELES_SMS.lienPaiement(rdv, session.url, montant), "MANUEL", "operateur");
          const courriel = await emailLienPaiement(rdv, session.url, montant);
          if (sms?.statut === "ECHEC" && !courriel.envoye) {
            await oublierLien();
            return NextResponse.json(
              { error: `Le lien n'a pu être transmis ni par SMS ni par e-mail (${courriel.erreur ?? sms?.erreur}).` },
              { status: 502 }
            );
          }
        } catch (e) {
          console.error("Lien de paiement du solde impossible", e);
          await oublierLien();
          return NextResponse.json(
            { error: "Le lien de paiement n'a pas pu être créé. Réessayez, ou encaissez autrement." },
            { status: 502 }
          );
        }
      }
    } catch (e) {
      if (e instanceof ConflitDeVersion) return NextResponse.json({ error: e.message }, { status: 409 });
      throw e;
    }

    return NextResponse.json(await rendezVousAvecRelations(rdv.id));
}

