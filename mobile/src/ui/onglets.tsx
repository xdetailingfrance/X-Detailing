import { useWindowDimensions, type ColorValue } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { Icone } from "@/ui/base";
import { c, graisse } from "@/lib/theme";
import { vibrer } from "@/lib/vibrer";
import { useTeinte } from "@/ui/teinte";

export const ecouteOnglets = { tabPress: () => vibrer.choix() };

/** Barre assez haute pour l'icône et son libellé, barre de geste comprise. */
export function useOptionsOnglets() {
  const { bottom } = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const teinte = useTeinte();
  return {
    headerShown: false,
    tabBarActiveTintColor: teinte,
    tabBarInactiveTintColor: c.gris,
    tabBarLabelStyle: { fontWeight: graisse.moyen, fontSize: width < 350 ? 9 : 10, lineHeight: 14 },
    tabBarItemStyle: { paddingHorizontal: 0 },
    tabBarStyle: { backgroundColor: "#fff", borderTopColor: c.trait, height: 60 + bottom, paddingTop: 4 },
    tabBarHideOnKeyboard: true,
  };
}
export const onglet = (title: string, Ic: Icone) => ({
  title,
  tabBarIcon: ({ color, focused }: { color: ColorValue; focused: boolean }) => <Ic color={color as string} size={24} strokeWidth={focused ? 2.5 : 1.8} />,
});
