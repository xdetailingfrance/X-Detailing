import { Image } from "expo-image";
import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { ScrollView, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRequete } from "@/lib/requete";
import { c, rayon } from "@/lib/theme";
import type { Catalogue } from "@/lib/types";
import { Bouton, Logo, T } from "@/ui/base";
import { PHOTOS } from "@/ui/photos-maison";

/** Ouverture : le camion, une phrase, deux boutons. Rien n'exige un compte avant de payer. */
export default function Bienvenue() {
  const marges = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { donnees } = useRequete<Catalogue>("/api/reservation/catalogue", true);
  return (
    <View style={{ flex: 1, backgroundColor: c.fond }}>
      <StatusBar style="light" />
      <ScrollView bounces={false} contentContainerStyle={{ flexGrow: 1 }}>
        <Image source={PHOTOS.camion} style={{ flexGrow: 1, minHeight: height * 0.28, backgroundColor: c.nuit }} contentFit="cover" contentPosition={{ left: "50%", top: "38%" }} accessibilityLabel="Le camion-atelier X Detailing" />
        <View style={{ marginTop: -rayon.feuille, backgroundColor: c.fond, borderTopLeftRadius: rayon.feuille, borderTopRightRadius: rayon.feuille, paddingHorizontal: 24, paddingTop: 28, paddingBottom: 24, gap: 10 }}>
          <View style={{ marginBottom: 10 }}><Logo taille={56} /></View>
          <T poids="gras" taille={width < 350 ? 30 : 36} accessibilityRole="header">{"Le lavage premium\nqui vient à vous."}</T>
          <T taille={17} couleur={c.gris}>
            {`À domicile, au bureau ou au parking. Bordeaux${donnees ? ` et ${donnees.zone.maxKm} km autour.` : " et ses alentours."}`}
          </T>
        </View>
      </ScrollView>
      <View style={{ paddingHorizontal: 24, paddingTop: 4, paddingBottom: Math.max(marges.bottom, 16) + 8, gap: 10 }}>
        <Bouton onPress={() => router.push("/client")}>Réserver un lavage</Bouton>
        <Bouton genre="pale" onPress={() => router.push("/connexion")}>J&apos;ai déjà un compte</Bouton>
      </View>
    </View>
  );
}
