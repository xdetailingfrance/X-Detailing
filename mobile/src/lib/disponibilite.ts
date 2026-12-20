import * as Location from "expo-location";
import { api } from "@/lib/api";

/**
 * « Je suis disponible » : la position part une fois, puis à chaque retour
 * dans l'application. Elle ne suit pas l'opérateur en arrière-plan, et le
 * serveur l'oublie au bout d'une heure. Rend un message s'il faut agir.
 */
export async function seDeclarer(): Promise<string | null> {
  const { granted } = await Location.requestForegroundPermissionsAsync();
  if (!granted) return "Autorisez la localisation dans les réglages du téléphone.";
  const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
  await api("/api/operateur/disponibilite", { methode: "PUT", corps: { latitude: coords.latitude, longitude: coords.longitude } });
  return null;
}
export const seRetirer = () => api("/api/operateur/disponibilite", { methode: "DELETE" });
