import type { Compte } from "@/lib/types";

/**
 * L'écran qui correspond au lien d'une notification. Ces liens sont ceux du
 * site ; un lien inconnu, ou d'un espace fermé à ce compte, n'ouvre rien.
 */
export function ecranDuLien(lien: string | null | undefined, compte: Compte): string | null {
  if (!lien) return null;
  const id = "([\\w-]+)";
  const trouve = (modele: string) => new RegExp(`^${modele}$`).exec(lien);
  if (compte.role === "CLIENT") {
    return lien === "/client/reserver" || trouve(`/client/(?:lavage|suivi)/${id}`) ? lien : null;
  }
  if (compte.role.startsWith("PRO_")) {
    if (!lien.startsWith("/espace-pro")) return null;
    return lien.startsWith("/espace-pro/factures") && compte.permissions.includes("factures") ? "/pro/factures" : "/pro";
  }
  if (lien === "/operateur/licence") return compte.operateur ? lien : null;
  if (lien === "/operateur") return compte.operateur ? "/operateur" : null;
  const demande = trouve(`/operateur/demandes/${id}`);
  if (demande) return compte.operateur ? `/operateur/demande/${demande[1]}` : null;
  const mission = trouve(`/operateur/rendez-vous/${id}`);
  if (mission) return compte.operateur ? `/operateur/rdv/${mission[1]}` : null;
  if (compte.role === "OPERATEUR") return lien.startsWith("/back-office/reseau/") ? "/operateur/licence" : null;
  const rdv = trouve(`/back-office/rendez-vous/${id}`);
  if (rdv) return `/direction/rdv/${rdv[1]}`;
  const licencie = trouve(`/back-office/reseau/licencies/${id}`);
  if (licencie) return compte.permissions.includes("reseau") ? `/direction/licencie/${licencie[1]}` : compte.operateur ? "/operateur/licence" : null;
  return lien.startsWith("/back-office/devis") ? "/direction/devis" : null;
}
