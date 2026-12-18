import * as SecureStore from "expo-secure-store";

// Le jeton vit dans le trousseau du téléphone. « Après le premier
// déverrouillage » : le partage de position doit pouvoir le lire écran
// éteint, pendant que l'opérateur conduit.
const options = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };
const CLE = "xd_jeton";

export const lireJeton = () => SecureStore.getItemAsync(CLE, options);
export const ecrireJeton = (jeton: string) => SecureStore.setItemAsync(CLE, jeton, options);
export const effacerJeton = () => SecureStore.deleteItemAsync(CLE, options);
