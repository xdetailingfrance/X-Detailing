import { StatusBar } from "expo-status-bar";
import ChevronLeft from "lucide-react-native/icons/chevron-left";
import type { ReactNode } from "react";
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { c } from "@/lib/theme";
import { Carte, retour, T } from "@/ui/base";

/** Écran d'entrée : le logo sur fond de nuit, une carte, et ses suites. */
export function Porte({ titre, detail, children, bas }: { titre: string; detail: string; children: ReactNode; bas?: ReactNode }) {
  const marges = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.nuit }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <StatusBar style="light" />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, justifyContent: "center", padding: 20, paddingTop: marges.top + 56, paddingBottom: marges.bottom + 20, gap: 24 }}>
        <Image source={require("../../assets/logo.png")} style={{ width: 160, height: 130, alignSelf: "center" }} resizeMode="contain" accessibilityLabel="X Detailing" />
        <Carte style={{ gap: 16, padding: 20 }}>
          <View>
            <T poids="tresGras" taille={24} accessibilityRole="header">{titre}</T>
            <T couleur={c.gris} taille={14}>{detail}</T>
          </View>
          {children}
        </Carte>
        {bas}
      </ScrollView>
      <Pressable onPress={retour} hitSlop={12} accessibilityRole="button" accessibilityLabel="Retour" style={{ position: "absolute", top: marges.top + 8, left: 14, width: 44, height: 44, justifyContent: "center" }}>
        <ChevronLeft color="#fff" size={26} />
      </Pressable>
    </KeyboardAvoidingView>
  );
}

export function Lien({ children, onPress, clair = false }: { children: string; onPress: () => void; clair?: boolean }) {
  return (
    <Pressable onPress={onPress} hitSlop={10} accessibilityRole="button" style={{ alignSelf: "center", paddingVertical: 8 }}>
      <T poids="demi" couleur={clair ? "#fff" : c.violet} style={{ textAlign: "center" }}>{children}</T>
    </Pressable>
  );
}
