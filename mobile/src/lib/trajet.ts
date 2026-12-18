import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Location from "expo-location";
import * as TaskManager from "expo-task-manager";
import { api, ErreurApi } from "@/lib/api";

/*
 * Position partagée avec le client, du départ à l'arrivée et jamais en
 * dehors.
 *
 * Elle continue quand l'opérateur passe sur Waze : une simple surveillance
 * au premier plan s'arrêterait à ce moment-là, précisément quand le client
 * regarde la carte. Le partage est démarré à la main, téléphone en main ;
 * l'autorisation « pendant l'utilisation » suffit donc, et le système
 * affiche son témoin de localisation tout du long.
 */
const TACHE = "xd-trajet";
const CLE = "xd_trajet_rdv";

TaskManager.defineTask<{ locations: Location.LocationObject[] }>(TACHE, async ({ data, error }) => {
  if (error) return;
  const position = data?.locations?.at(-1);
  const rdvId = await AsyncStorage.getItem(CLE);
  if (!rdvId) return arreterPartage();
  if (!position) return;
  try {
    await api(`/api/operateur/rendez-vous/${rdvId}/position`, {
      corps: { latitude: position.coords.latitude, longitude: position.coords.longitude },
    });
  } catch (e) {
    // Trajet terminé, dossier réaffecté ou session fermée : on cesse de
    // transmettre. Une coupure réseau, elle, se rattrape au point suivant.
    if (e instanceof ErreurApi && [401, 403, 404, 409].includes(e.statut)) await arreterPartage();
  }
});

/** Démarre le partage. Rend un message si l'opérateur doit agir, sinon null. */
export async function demarrerPartage(rdvId: string): Promise<string | null> {
  const { granted } = await Location.requestForegroundPermissionsAsync();
  if (!granted) return "Position non partagée : autorisez la localisation dans les réglages du téléphone.";
  try {
    await AsyncStorage.setItem(CLE, rdvId);
    await Location.startLocationUpdatesAsync(TACHE, {
      accuracy: Location.Accuracy.High,
      timeInterval: 15000,
      distanceInterval: 50,
      activityType: Location.ActivityType.AutomotiveNavigation,
      showsBackgroundLocationIndicator: true,
      foregroundService: {
        notificationTitle: "Trajet en cours",
        notificationBody: "Votre position est partagée avec le client jusqu'à votre arrivée.",
        notificationColor: "#6D28D9",
        killServiceOnDestroy: true,
      },
    });
    return null;
  } catch {
    await AsyncStorage.removeItem(CLE);
    return "Position non partagée : le téléphone a refusé le suivi.";
  }
}

export async function partageActif(rdvId: string) {
  return (await AsyncStorage.getItem(CLE)) === rdvId && (await Location.hasStartedLocationUpdatesAsync(TACHE));
}

export async function arreterPartage() {
  await AsyncStorage.removeItem(CLE);
  if (await Location.hasStartedLocationUpdatesAsync(TACHE).catch(() => false)) {
    await Location.stopLocationUpdatesAsync(TACHE).catch(() => {});
  }
}
