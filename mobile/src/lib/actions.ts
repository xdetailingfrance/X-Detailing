import { Alert, Linking, Platform } from "react-native";

export function avertir(titre: string, message?: string) {
  if (Platform.OS === "web") window.alert([titre, message].filter(Boolean).join("\n\n"));
  else Alert.alert(titre, message);
}

/** Demande de confirmation ; vrai si la personne valide. */
export function confirmer(titre: string, message: string, valider: string, danger = false): Promise<boolean> {
  if (Platform.OS === "web") return Promise.resolve(window.confirm(`${titre}\n\n${message}`));
  return new Promise((resolve) =>
    Alert.alert(
      titre,
      message,
      [
        { text: "Retour", style: "cancel", onPress: () => resolve(false) },
        { text: valider, style: danger ? "destructive" : "default", onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) }
    )
  );
}

export async function ouvrir(url: string, echec: string) {
  try {
    await Linking.openURL(url);
  } catch {
    avertir(echec);
  }
}
const numero = (t: string) => t.replace(/[^\d+]/g, "");
export const appeler = (t: string) => ouvrir(`tel:${numero(t)}`, "Appel impossible depuis cet appareil.");
export const ecrireSms = (t: string) => ouvrir(`sms:${numero(t)}`, "SMS impossible depuis cet appareil.");
export const ecrireMail = (m: string) => ouvrir(`mailto:${m}`, "Aucune messagerie configurée.");

/** Waze s'il est installé, sinon l'application de plans du téléphone. */
export async function itineraire(a: { adresse: string; codePostal: string | null; ville: string; latitude?: number | null; longitude?: number | null }) {
  const texte = encodeURIComponent([a.adresse, a.codePostal, a.ville].filter(Boolean).join(" "));
  const point = a.latitude != null && a.longitude != null ? `${a.latitude},${a.longitude}` : null;
  if (Platform.OS !== "web") {
    try {
      await Linking.openURL(point ? `waze://?ll=${point}&navigate=yes` : `waze://?q=${texte}&navigate=yes`);
      return;
    } catch {
      // Waze absent.
    }
  }
  await ouvrir(
    Platform.OS === "ios"
      ? `http://maps.apple.com/?daddr=${texte}`
      : `https://www.google.com/maps/dir/?api=1&destination=${texte}`,
    "Aucune application de plans disponible."
  );
}
