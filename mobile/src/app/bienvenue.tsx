import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { Image, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRequete } from "@/lib/requete";
import { cc } from "@/lib/theme";
import type { Catalogue } from "@/lib/types";
import { Bouton, T } from "@/ui/base";
import { Halo } from "@/ui/Reflet";

/** Ouverture. Rien n'exige un compte avant de payer. */
export default function Bienvenue() {
  const marges = useSafeAreaInsets();
  const { donnees } = useRequete<Catalogue>("/api/reservation/catalogue");
  return (
    <View style={{ flex: 1, backgroundColor: cc.nuit }}>
      <StatusBar style="light" />
      <Halo cx={0.5} cy={0.72} rayon={0.6} force={0.55} />
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: "center", paddingHorizontal: 24, paddingTop: marges.top + 20, paddingBottom: 12 }}>
        <Image source={require("../../assets/logo.png")} style={{ width: "86%", aspectRatio: 1.236, alignSelf: "center" }} resizeMode="contain" accessibilityLabel="X Detailing" />
        <T poids="gras" taille={27} couleur="#fff" style={{ textAlign: "center", marginTop: 26, letterSpacing: -0.4 }} accessibilityRole="header">{"Le lavage premium\nqui vient à vous."}</T>
        <T taille={14.5} couleur="#A29DAE" style={{ textAlign: "center", marginTop: 10, minHeight: 40 }}>
          {`Domicile, bureau ou parking · Bordeaux${donnees ? ` et ${donnees.zone.maxKm} km autour` : " et ses alentours"}`}
        </T>
      </ScrollView>
      <View style={{ paddingHorizontal: 24, paddingBottom: Math.max(marges.bottom, 16) + 16, gap: 12 }}>
        <Bouton onPress={() => router.push("/client")}>Réserver un lavage</Bouton>
        <Pressable onPress={() => router.push("/connexion")} accessibilityRole="button" style={({ pressed }) => ({ minHeight: 52, borderRadius: 15, borderWidth: 1, borderColor: "#2D2739", alignItems: "center", justifyContent: "center", opacity: pressed ? 0.7 : 1 })}>
          <T poids="demi" taille={16} couleur="#fff">J&apos;ai déjà un compte</T>
        </Pressable>
      </View>
    </View>
  );
}
