// Rôles et permissions, vérifiés côté serveur (src/proxy.ts pour chaque
// page et API, puis dans les pages et routes sensibles).
import type { RoleUtilisateur } from "@/lib/types";
import { estRolePro, type RolePro } from "@/lib/pro";

export type Permission =
  | "planning" // réservations, planning, affectations
  | "clients"
  | "devis"
   | "sms"
   | "lola"
   | "operateurs" // fiches et horaires des opérateurs
   | "tarifs" // prestations, prix, options
   | "finances" // CA, encaissements, dépenses
   | "pro" // espaces professionnels : sociétés, contrats, grilles HT
   | "reseau" // licenciés, secteurs du réseau, parts X Detailing
  | "audit"; // journal d'audit

const TOUTES: Permission[] = ["planning", "clients", "devis", "sms", "lola", "operateurs", "tarifs", "finances","pro", "reseau", "audit"];

// Les rôles PRO_ n'ont AUCUNE permission de back-office : ils appartiennent
// à une société cliente, pas à X Detailing. Leur propre espace est gouverné
// par PERMISSIONS_PRO, plus bas, et cloisonné sur leur entreprise.
export const PERMISSIONS_PAR_ROLE: Record<RoleUtilisateur, Permission[]> = {
  OWNER: TOUTES,
  RESPONSABLE: ["planning", "clients", "devis", "sms", "lola", "operateurs"],
  COMMERCIAL: ["planning", "clients", "devis", "sms", "lola"],
  COMPTABLE: ["finances"],
  OPERATEUR: [],
  PRO_RESPONSABLE: [],
  PRO_UTILISATEUR: [],
  PRO_COMPTABLE: [],
  CLIENT: [],
};

export const LIBELLE_ROLE: Record<RoleUtilisateur, string> = {
  OWNER: "Directeur",
  RESPONSABLE: "Responsable",
  COMMERCIAL: "Commercial",
  OPERATEUR: "Opérateur",
  COMPTABLE: "Comptable",
  PRO_RESPONSABLE: "Responsable (pro)",
  PRO_UTILISATEUR: "Utilisateur (pro)",
  PRO_COMPTABLE: "Comptable (pro)",
  CLIENT: "Client",
};

export function aLaPermission(role: RoleUtilisateur, permission: Permission) {
  return PERMISSIONS_PAR_ROLE[role]?.includes(permission) ?? false;
}

// Permission requise par chemin (le plus long préfixe l'emporte).
const REGLES: [string, Permission][] = [
  ["/back-office/finances", "finances"],
  ["/api/finances", "finances"],
  ["/back-office/packs", "tarifs"],
  ["/api/packs", "tarifs"],
  ["/api/options", "tarifs"],
  ["/api/promotions", "tarifs"],
  ["/back-office/promotions", "tarifs"],
  ["/back-office/operateurs", "operateurs"],
  ["/api/operateurs", "operateurs"],
  ["/api/secteurs", "operateurs"],
  ["/back-office/planning", "planning"],
  ["/back-office/rendez-vous", "planning"],
  ["/api/rendez-vous", "planning"],
  ["/back-office/clients", "clients"],
  ["/api/clients", "clients"],
  ["/back-office/devis", "devis"],
  ["/api/devis", "devis"],
  ["/back-office/sms", "sms"],
  ["/api/sms", "sms"],
  ["/api/assistant", "lola"],
  ["/back-office/journal", "audit"],
  ["/back-office/reservations", "planning"],
  ["/back-office/interventions", "planning"],
  ["/back-office/gps", "planning"],
  ["/back-office/crm", "clients"],
  ["/back-office/leads", "clients"],
  ["/back-office/facturation", "finances"],
  ["/api/facturation", "finances"],
  ["/back-office/depenses", "finances"],
  ["/back-office/marketing", "finances"],
  ["/back-office/rapports", "finances"],
  ["/back-office/automatisations", "sms"],
  ["/back-office/lola", "lola"],
  ["/back-office/parametres", "tarifs"],
  ["/back-office/espaces-pro", "pro"],
  ["/api/entreprises", "pro"],
  ["/api/contrats", "pro"],
  ["/api/siret", "pro"],
  // Lectures de l'application mobile de la direction. La première ligne
  // ferme tout ce qui n'est pas nommé ensuite.
  ["/back-office/reseau", "reseau"],
  ["/api/reseau", "reseau"],
  ["/api/direction", "planning"],
  ["/api/direction/clients", "clients"],
  ["/api/direction/devis", "devis"],
  ["/api/direction/factures", "finances"],
  ["/api/direction/statistiques", "finances"],
  ["/api/direction/contrats", "pro"],
  ["/api/direction/promotions", "tarifs"],
];

export function permissionRequise(chemin: string): Permission | null {
  const regle = REGLES.filter(([prefixe]) => chemin === prefixe || chemin.startsWith(`${prefixe}/`)).sort(
    (a, b) => b[0].length - a[0].length
  )[0];
  return regle ? regle[1] : null;
}

// Page d'arrivée du back-office selon le rôle.
export function accueilDuRole(role: RoleUtilisateur) {
  if (role === "OPERATEUR") return "/operateur";
  if (role === "COMPTABLE") return "/back-office/finances";
  if (role === "PRO_COMPTABLE") return "/espace-pro/factures";
  if (role === "PRO_RESPONSABLE" || role === "PRO_UTILISATEUR") return "/espace-pro";
  if (role === "CLIENT") return "/";
  return "/back-office";
}

// --- Espace Pro ------------------------------------------------------------
//
// Ce que chaque rôle professionnel peut faire DANS SA société. Le
// cloisonnement entre sociétés ne se joue pas ici : il est porté par
// l'entreprise lue dans la session (src/lib/espacePro.ts), et ces
// permissions ne font que découper l'espace d'une même société.

export type PermissionPro =
  | "planning" // voir le planning et ses propres rendez-vous
  | "reserver" // poser, déplacer, annuler un rendez-vous
  | "factures" // factures, relevés, exports
  | "equipe" // inviter et retirer des collègues
  | "sites" // ajouter, modifier, retirer un site d'intervention
  | "contrat"; // consulter le contrat et le signer

export const PERMISSIONS_PRO: Record<RolePro, PermissionPro[]> = {
  PRO_RESPONSABLE: ["planning", "reserver", "factures", "equipe", "sites", "contrat"],
  PRO_UTILISATEUR: ["planning", "reserver"],
  // Le comptable lit les factures et n'atteint JAMAIS le planning : il n'a
  // pas à savoir où et quand les véhicules de la société sont lavés.
  PRO_COMPTABLE: ["factures"],
};

export function aLaPermissionPro(role: RoleUtilisateur, permission: PermissionPro): boolean {
  return estRolePro(role) ? PERMISSIONS_PRO[role].includes(permission) : false;
}

const REGLES_PRO: [string, PermissionPro][] = [
  ["/espace-pro/planning", "planning"],
  ["/espace-pro/reserver", "reserver"],
  ["/espace-pro/rendez-vous", "planning"],
  ["/espace-pro/vehicules", "planning"],
  ["/espace-pro/factures", "factures"],
  ["/espace-pro/equipe", "equipe"],
  ["/espace-pro/contrat", "contrat"],
  ["/api/pro/disponibilites", "planning"],
  ["/api/pro/reservations", "reserver"],
  ["/api/pro/vehicules", "planning"],
  ["/api/pro/factures", "factures"],
  ["/api/pro/releves", "factures"],
  ["/api/pro/equipe", "equipe"],
  ["/api/pro/contrat", "contrat"],
  ["/api/pro/mobile/releve", "factures"],
  ["/api/pro/mobile/factures", "factures"],
  ["/api/pro/mobile/reserver", "reserver"],
];

export function permissionProRequise(chemin: string): PermissionPro | null {
  const regle = REGLES_PRO.filter(([prefixe]) => chemin === prefixe || chemin.startsWith(`${prefixe}/`)).sort(
    (a, b) => b[0].length - a[0].length
  )[0];
  return regle ? regle[1] : null;
}

