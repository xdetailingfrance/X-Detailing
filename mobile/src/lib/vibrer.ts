import * as Haptics from "expo-haptics";
import { Platform } from "react-native";

/** Retour sous le doigt. Muet dans un navigateur et sur un appareil sans moteur. */
const jouer = (f: () => Promise<void>) => () => {
  if (Platform.OS !== "web") f().catch(() => {});
};
export const vibrer = {
  choix: jouer(() => Haptics.selectionAsync()),
  appui: jouer(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  succes: jouer(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
};
