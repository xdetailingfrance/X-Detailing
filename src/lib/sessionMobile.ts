import { createHash } from "node:crypto";
import { signerSession, verifierSession, type SessionPayload } from "@/lib/auth";
import { db } from "@/lib/db";
import type { Utilisateur } from "@/lib/types";

/**
 * Session de l'application mobile.
 *
 * Trente jours, parce qu'un opérateur ne ressaisit pas son mot de passe
 * chaque matin devant un client. En contrepartie le jeton n'est qu'une
 * carte de visite : le compte est relu en base à chaque appel. Un compte
 * désactivé, un rôle changé ou un mot de passe modifié prennent effet
 * aussitôt, sans attendre l'expiration.
 */
export const DUREE_SESSION_MOBILE_SECONDES = 60 * 60 * 24 * 30;

const empreinteDe = (passwordHash: string) => createHash("sha256").update(passwordHash).digest("hex").slice(0, 24);

export async function jetonMobile(utilisateur: Utilisateur) {
  return signerSession(
    {
      sub: utilisateur.id,
      role: utilisateur.role,
      operateurId: utilisateur.operateurId,
      email: utilisateur.email,
      entrepriseId: utilisateur.entrepriseId,
      mobile: true,
      empreinte: empreinteDe(utilisateur.passwordHash),
    },
    DUREE_SESSION_MOBILE_SECONDES
  );
}

/** La session portée par « Authorization: Bearer … », ou null. */
export async function sessionMobile(autorisation: string): Promise<SessionPayload | null> {
  const jeton = /^Bearer (\S+)$/.exec(autorisation)?.[1];
  const session = jeton ? await verifierSession(jeton) : null;
  if (!session?.mobile) return null;

  const utilisateur = await db.utilisateur.findUnique({ where: { id: session.sub } });
  if (!utilisateur?.actif || empreinteDe(utilisateur.passwordHash) !== session.empreinte) return null;
  return {
    sub: utilisateur.id,
    role: utilisateur.role,
    operateurId: utilisateur.operateurId,
    email: utilisateur.email,
    entrepriseId: utilisateur.entrepriseId,
    mobile: true,
  };
}
