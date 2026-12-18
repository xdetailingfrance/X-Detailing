// Navigateur : pas de suivi en arrière-plan, donc pas de partage annoncé.
export const demarrerPartage = async (_rdvId: string): Promise<string | null> =>
  "Position non partagée : disponible dans l'application installée.";
export const partageActif = async (_rdvId: string) => false;
export const arreterPartage = async () => {};
