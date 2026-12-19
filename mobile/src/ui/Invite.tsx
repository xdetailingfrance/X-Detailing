import { router } from "expo-router";
import { View } from "react-native";
import { cc } from "@/lib/theme";
import { Bouton, Page, T } from "@/ui/base";
import { TitrePage } from "@/ui/client";

/** Onglet d'un visiteur sans compte. */
export function Invite({ titre, texte }: { titre: string; texte: string }) {
  return (
    <Page entete={<TitrePage>{titre}</TitrePage>}>
      <T couleur={cc.gris} taille={15.5}>{texte}</T>
      <View style={{ gap: 12, marginTop: 8 }}>
        <Bouton onPress={() => router.push("/inscription")}>Créer mon compte</Bouton>
        <Bouton genre="contour" onPress={() => router.push("/connexion")}>Se connecter</Bouton>
      </View>
    </Page>
  );
}
