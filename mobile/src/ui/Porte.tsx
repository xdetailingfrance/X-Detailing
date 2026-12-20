import ArrowLeft from "lucide-react-native/icons/arrow-left";
import type { ReactNode } from "react";
import { Pressable, View } from "react-native";
import { c } from "@/lib/theme";
import { Logo, Page, retour, T } from "@/ui/base";

/** Écran d'entrée : connexion, inscription, mot de passe. */
export function Porte({ titre, detail, children, bas }: { titre: string; detail: string; children: ReactNode; bas?: ReactNode }) {
  return (
    <Page
      entete={
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Pressable onPress={retour} hitSlop={12} accessibilityRole="button" accessibilityLabel="Retour" style={{ width: 44, height: 44, justifyContent: "center" }}>
            <ArrowLeft color={c.encre} size={24} />
          </Pressable>
          <Logo />
        </View>
      }
    >
      <View style={{ gap: 4, marginTop: 12, marginBottom: 4 }}>
        <T poids="gras" taille={32} accessibilityRole="header">{titre}</T>
        <T couleur={c.gris}>{detail}</T>
      </View>
      {children}
      {bas}
    </Page>
  );
}

export function Lien({ children, onPress }: { children: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} hitSlop={10} accessibilityRole="button" style={{ alignSelf: "center", paddingVertical: 8 }}>
      <T poids="demi" style={{ textAlign: "center" }}>{children}</T>
    </Pressable>
  );
}
