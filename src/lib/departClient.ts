/**
 * Le laveur part : le client reçoit de quoi le suivre, avec ou sans compte.
 *
 * Trois canaux indépendants. Le SMS porte le lien de suivi : c'est le seul qui
 * atteigne un client sans application ni adresse e-mail. La panne d'un canal
 * ne prive pas des autres, et n'empêche pas le départ.
 */
import { emailOperateurEnRoute, origineSite } from "@/lib/email";
import { prevenirClientRdv, sansBloquer } from "@/lib/notificationsRdv";
import { MODELES_SMS, smsAuClient } from "@/lib/sms";
import type { RendezVous } from "@/lib/types";

export async function annoncerDepart(rdv: RendezVous) {
  // Une société suit ses lavages depuis son espace : pas de SMS.
  if (!rdv.entrepriseId) {
    await sansBloquer(async () =>
      smsAuClient(rdv, await MODELES_SMS.departClient(rdv, `${origineSite()}/suivi/${rdv.suiviToken}`), "OPERATEUR_EN_ROUTE", "operateur")
    );
  }
  await sansBloquer(() => emailOperateurEnRoute(rdv));
  await prevenirClientRdv(rdv, "EN_ROUTE");
}
