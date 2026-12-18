import type { ColorValue } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { Icone } from "@/ui/base";
import { c, police } from "@/lib/theme";

/** Barre assez haute pour l'icône et son libellé, barre de geste comprise. */
export function useOptionsOnglets() {
  const { bottom } = useSafeAreaInsets();
  return {
    headerShown: false,
    tabBarActiveTintColor: c.violet,
    tabBarInactiveTintColor: c.gris,
    tabBarLabelStyle: { fontFamily: police.demi, fontSize: 10.5, lineHeight: 15 },
    tabBarItemStyle: { paddingHorizontal: 0 },
    tabBarStyle: { backgroundColor: "#fff", borderTopColor: c.trait, height: 60 + bottom, paddingTop: 4 },
    tabBarHideOnKeyboard: true,
  };
}
export const onglet = (title: string, Ic: Icone) => ({
  title,
  tabBarIcon: ({ color }: { color: ColorValue }) => <Ic color={color as string} size={23} />,
});
