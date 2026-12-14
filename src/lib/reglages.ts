/**
 * Les réglages de la maison, lus là où ils servent.
 *
 * Volontairement minuscule : un seul enregistrement, verrouillé à la ligne
 * 1, et des lectures qui renvoient toujours une valeur utilisable même
 * quand la table est vide — une migration fraîche ne doit pas empêcher de
 * poser un contrat.
 */
import { db } from "@/lib/db";

/** Temps de route proposé aux nouveaux contrats professionnels, en minutes. */
export async function tamponParDefaut(): Promise<number> {
  const reglages = await db.reglages.findUnique({
    where: { verrou: 1 },
    select: { tamponTrajetMinutes: true },
  });
  return reglages?.tamponTrajetMinutes ?? 0;
}
