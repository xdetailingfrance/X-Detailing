// Piste d'audit des actions sensibles (table JournalAudit). Une entrée n'est
// jamais modifiée ni supprimée par l'application.
import type { Prisma } from "@/generated/prisma/client";
import { db, type Tx } from "@/lib/db";
import type { SessionPayload } from "@/lib/auth";

/**
 * Qui agit. `sub` vaut null quand l'acteur s'est identifié par une adresse
 * qui ne correspond à aucun compte — une tentative de connexion sur un
 * compte inexistant doit se consigner comme les autres.
 */
export type Acteur =
  | (Omit<Pick<SessionPayload, "sub" | "email">, "sub"> & { sub: string | null })
  | "systeme"
  | "stripe"
  | "client"
  | "lola";

export async function journaliser(
  params: {
    acteur: Acteur;
    action: string;
    entite: string;
    entiteId?: string | null;
    details?: Prisma.InputJsonValue;
  },
  tx: Tx = db
) {
  const { acteur } = params;
  await tx.journalAudit.create({
    data: {
      acteurId: typeof acteur === "string" ? null : acteur.sub,
      acteur: typeof acteur === "string" ? acteur : acteur.email,
      action: params.action,
      entite: params.entite,
      entiteId: params.entiteId ?? null,
      details: params.details,
    },
  });
}


/**
 * Nombre d'échecs de connexion récents pour une adresse.
 *
 * Le journal sert de compteur : il consigne déjà chaque échec, horodaté et
 * non modifiable. Une table de plus pour la même information se
 * désynchroniserait du jour où l'une serait purgée sans l'autre.
 */
export async function echecsRecents(email: string, minutes = 15): Promise<number> {
  return db.journalAudit.count({
    where: {
      action: "CONNEXION_ECHOUEE",
      acteur: email,
      createdAt: { gte: new Date(Date.now() - minutes * 60000) },
    },
  });
}
