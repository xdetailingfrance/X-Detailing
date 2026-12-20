import type { Ton } from "@/ui/base";

export type StatutLicencie = "EN_ATTENTE" | "ACTIF" | "SUSPENDU" | "REFUSE";
export const ETAT_LICENCIE: Record<StatutLicencie, [string, Ton]> = { EN_ATTENTE: ["À valider", "jaune"], ACTIF: ["Actif", "vert"], SUSPENDU: ["Suspendu", "rouge"], REFUSE: ["Refusé", "gris"] };
