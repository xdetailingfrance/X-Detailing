// Navigateur : sert seulement à vérifier les écrans en développement.
const CLE = "xd_jeton";
export const lireJeton = async () => sessionStorage.getItem(CLE);
export const ecrireJeton = async (jeton: string) => sessionStorage.setItem(CLE, jeton);
export const effacerJeton = async () => sessionStorage.removeItem(CLE);
