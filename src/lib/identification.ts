import type { Utilisateur } from "@/lib/types";
import { echecsRecents, journaliser } from "@/lib/audit";
import { verifierMotDePasse } from "@/lib/auth";
import { db } from "@/lib/db";

export type ResultatIdentification =
  | { ok: true; utilisateur: Utilisateur }
  | { ok: false; status: number; error: string };

/**
 * Vérification d'un e-mail et d'un mot de passe, commune au site et à
 * l'application mobile : une seule limitation des tentatives, un seul
 * journal.
 *
 * Ne renvoie jamais d'information permettant de distinguer « compte
 * inconnu » de « mot de passe invalide », pour ne pas faciliter
 * l'énumération de comptes.
 */
export async function identifier(body: unknown): Promise<ResultatIdentification> {
  const corps = body as { email?: unknown; motDePasse?: unknown } | null;
  const email = typeof corps?.email === "string" ? corps.email.trim().toLowerCase() : "";
  const motDePasse = typeof corps?.motDePasse === "string" ? corps.motDePasse : "";
  if (!email || !motDePasse) return { ok: false, status: 400, error: "Identifiants requis" };

  /*
   * Cinq échecs en un quart d'heure ferment la porte pour cette adresse :
   * sans cela, un mot de passe se trouve par essais successifs, et
   * l'Espace Pro ouvre des comptes à des sociétés entières.
   *
   * Le blocage porte sur l'adresse et non sur l'IP — une IP partagée
   * bloquerait des innocents, et une IP changeante ne bloquerait rien.
   */
  if ((await echecsRecents(email)) >= 5) {
    return { ok: false, status: 429, error: "Trop de tentatives. Réessayez dans quelques minutes." };
  }

  const utilisateur = await db.utilisateur.findUnique({ where: { email } });
  const valide =
    !!utilisateur && utilisateur.actif && (await verifierMotDePasse(motDePasse, utilisateur.passwordHash));
  if (!utilisateur || !valide) {
    // Consigné sous l'adresse saisie : un compte inexistant martelé de
    // tentatives est exactement ce qu'il faut ralentir aussi.
    const connu = utilisateur?.actif ? utilisateur.id : null;
    await journaliser({
      acteur: { sub: connu, email },
      action: "CONNEXION_ECHOUEE",
      entite: "Utilisateur",
      ...(connu ? { entiteId: connu } : {}),
    });
    return { ok: false, status: 401, error: "Identifiants invalides" };
  }

  await journaliser({
    acteur: { sub: utilisateur.id, email: utilisateur.email },
    action: "CONNEXION",
    entite: "Utilisateur",
    entiteId: utilisateur.id,
  });
  return { ok: true, utilisateur };
}
