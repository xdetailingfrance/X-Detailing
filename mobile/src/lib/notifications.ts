import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import { isRunningInExpoGo } from "expo";
import * as Notifications from "expo-notifications";
import { AndroidImportance } from "expo-notifications";
import { Linking, Platform } from "react-native";
import { api } from "@/lib/api";

/**
 * Notifications du téléphone.
 *
 * L'autorisation ne se demande qu'une fois sur iPhone : jamais au lancement,
 * toujours après un geste qui dit à quoi elle sert. Tout marche sans elle.
 */
export type EtatNotifications = "a-demander" | "refusees" | "coupees" | "actives";

const COUPEES = "xd_notifications_coupees";
const APPAREIL = "xd_appareil";
const RAPPEL = "prochain-lavage";

// Écran du direct ouvert : il annonce déjà lui-même ce qui arrive.
let silence: string | null = null;
export const taire = (id: string | null) => {
  silence = id;
};

Notifications.setNotificationHandler({
  handleNotification: async (n) => {
    const montrer = !(silence && String(n.request.content.data?.lien ?? "").endsWith(`/${silence}`));
    return { shouldShowBanner: montrer, shouldShowList: montrer, shouldPlaySound: montrer, shouldSetBadge: true };
  },
});

export async function etatNotifications(): Promise<EtatNotifications> {
  const p = await Notifications.getPermissionsAsync();
  if (!p.granted) return p.canAskAgain ? "a-demander" : "refusees";
  return (await AsyncStorage.getItem(COUPEES)) ? "coupees" : "actives";
}

async function demander() {
  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("rendez-vous", { name: "Rendez-vous", importance: AndroidImportance.HIGH });
  }
  const p = await Notifications.getPermissionsAsync();
  return p.granted || (p.canAskAgain && (await Notifications.requestPermissionsAsync()).granted);
}

/** Dit au serveur que ce téléphone est celui du compte connecté. Sans bruit si c'est impossible. */
export async function inscrireAppareil() {
  // Expo Go est l'application d'Expo, pas la nôtre : elle ne reçoit rien en notre nom.
  if (isRunningInExpoGo() || (await etatNotifications()) !== "actives") return;
  try {
    const projectId = Constants.expoConfig?.extra?.eas?.projectId as string | undefined;
    const { data: jeton } = await Notifications.getExpoPushTokenAsync({ projectId });
    await AsyncStorage.setItem(APPAREIL, jeton);
    await api("/api/auth/appareil", { corps: { jeton, plateforme: Platform.OS } });
  } catch (e) {
    console.warn("Téléphone non inscrit aux notifications", e);
  }
}

async function retirerAppareil() {
  const jeton = await AsyncStorage.getItem(APPAREIL);
  if (!jeton) return;
  // Hors réseau, le jeton est gardé : le prochain compte le reprendra à son nom.
  await api("/api/auth/appareil", { methode: "DELETE", corps: { jeton }, sansSession: true }).then(() => AsyncStorage.removeItem(APPAREIL), () => {});
}

export async function activerNotifications(): Promise<EtatNotifications> {
  if ((await etatNotifications()) === "refusees") {
    await Linking.openSettings();
    return "refusees";
  }
  if (await demander()) {
    await AsyncStorage.removeItem(COUPEES);
    await inscrireAppareil();
  }
  return etatNotifications();
}

export async function couperNotifications(): Promise<EtatNotifications> {
  await AsyncStorage.setItem(COUPEES, "1");
  await retirerAppareil();
  return etatNotifications();
}

/** À la déconnexion : ce téléphone ne doit plus rien afficher de ce compte. */
export async function quitterNotifications() {
  await Promise.allSettled([retirerAppareil(), Notifications.cancelAllScheduledNotificationsAsync(), Notifications.dismissAllNotificationsAsync(), Notifications.setBadgeCountAsync(0)]);
}

export const poserPastille = (n: number) => void Notifications.setBadgeCountAsync(n).catch(() => {});

/** Prévient les écrans ouverts qu'une notification vient d'arriver. */
export function surReception(f: () => void) {
  const ecoute = Notifications.addNotificationReceivedListener(f);
  return () => ecoute.remove();
}

/** Le lien de la notification touchée, application ouverte ou non. Donné une seule fois. */
export function surOuverture(f: (lien: string) => void) {
  const suivre = (r: Notifications.NotificationResponse | null) => {
    const lien = r?.notification.request.content.data?.lien;
    if (r) Notifications.clearLastNotificationResponse();
    if (typeof lien === "string") f(lien);
  };
  suivre(Notifications.getLastNotificationResponse());
  const ecoute = Notifications.addNotificationResponseReceivedListener(suivre);
  return () => ecoute.remove();
}

/** Rappel posé par le client lui-même, sur son téléphone seulement. */
export async function lireRappel(): Promise<Date | null> {
  const n = (await Notifications.getAllScheduledNotificationsAsync()).find((x) => x.identifier === RAPPEL);
  const date = Number(n?.content.data?.date);
  return date > Date.now() ? new Date(date) : null;
}

export async function poserRappel(date: Date): Promise<boolean> {
  if (!(await demander())) return false;
  await Notifications.scheduleNotificationAsync({
    identifier: RAPPEL,
    content: { title: "Votre rappel lavage", body: "Vous vouliez refaire laver votre voiture. Réservez en une minute.", data: { lien: "/client/reserver", date: date.getTime() } },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date, channelId: "rendez-vous" },
  });
  return true;
}
export const annulerRappel = () => Notifications.cancelScheduledNotificationAsync(RAPPEL);
