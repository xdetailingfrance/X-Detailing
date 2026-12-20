/**
 * Le centre de notifications : Espace Pro, équipe et application mobile.
 *
 * Une notification est posée en base, pas seulement envoyée par e-mail :
 * un message parti dans les indésirables disparaît, une cloche reste. Les
 * deux coexistent — l'e-mail prévient, la cloche garde la trace.
 *
 * Aucune notification ne traverse les sociétés : on écrit toujours à des
 * utilisateurs désignés, jamais à une liste construite autrement.
 */
import { db, type Tx } from "@/lib/db";
import { aLaPermissionPro, type PermissionPro } from "@/lib/permissions";
import { estRolePro } from "@/lib/pro";
import type { RendezVous } from "@/lib/types";
import { libelleDateHeure } from "@/lib/heure";
import { pousser } from "@/lib/push";

export type Notification = {
  type: string;
  titre: string;
  corps?: string | null;
  lien?: string | null;
};

/** Pose la même notification pour plusieurs comptes, et la fait sonner sur leurs téléphones. */
export async function notifier(utilisateurIds: string[], notification: Notification, tx: Tx = db) {
  if (utilisateurIds.length === 0) return 0;
  const { count } = await tx.notificationPro.createMany({
    data: utilisateurIds.map((utilisateurId) => ({
      utilisateurId,
      type: notification.type,
      titre: notification.titre,
      corps: notification.corps ?? null,
      lien: notification.lien ?? null,
    })),
  });
  // Dans une transaction, l'écriture peut encore être défaite : on ne sonne pas.
  if (tx === db) await pousser(utilisateurIds, notification);
  return count;
}

/**
 * Prévient les comptes d'une société qui ont la permission concernée.
 *
 * Le comptable ne reçoit donc rien sur le planning, et le responsable
 * reçoit tout : la cloche suit les mêmes droits que les écrans.
 */
export async function notifierEntreprise(
  entrepriseId: string,
  permission: PermissionPro,
  notification: Notification,
  tx: Tx = db
) {
  const comptes = await tx.utilisateur.findMany({
    where: { entrepriseId, actif: true },
    select: { id: true, role: true },
  });
  const cibles = comptes
    .filter((c) => estRolePro(c.role) && aLaPermissionPro(c.role, permission))
    .map((c) => c.id);
  return notifier(cibles, notification, tx);
}

/** Prévient la direction : les comptes internes qui gèrent les espaces pro. */
export async function notifierDirection(
  entreprise: { raisonSociale: string },
  rdv: RendezVous,
  tx: Tx = db
) {
  const direction = await tx.utilisateur.findMany({
    where: { actif: true, role: { in: ["OWNER", "RESPONSABLE"] } },
    select: { id: true },
  });
  return notifier(
    direction.map((u) => u.id),
    {
      type: rdv.statut === "EN_ATTENTE" ? "RDV_PRO_A_VALIDER" : "RDV_PRO",
      titre: `${entreprise.raisonSociale} — ${libelleDateHeure(rdv.dateHeure)}`,
      corps: rdv.statut === "EN_ATTENTE" ? "Ce rendez-vous attend une validation." : null,
      lien: `/back-office/rendez-vous/${rdv.id}`,
    },
    tx
  );
}

/** Marque des notifications comme lues — seulement celles du compte. */
export async function marquerLues(utilisateurId: string, ids?: string[]) {
  const { count } = await db.notificationPro.updateMany({
    where: { utilisateurId, lu: false, ...(ids?.length ? { id: { in: ids } } : {}) },
    data: { lu: true },
  });
  return count;
}
