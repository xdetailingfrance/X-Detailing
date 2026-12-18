import { router, useFocusEffect, type Href } from "expo-router";
import { useCallback } from "react";
import { View } from "react-native";
import { useSession } from "@/lib/session";
import { c } from "@/lib/theme";
import type { Compte } from "@/lib/types";
import { Bouton, T } from "@/ui/base";

function destination(compte: Compte | null | undefined): Href | null {
  if (!compte) return "/connexion";
  if (compte.role.startsWith("PRO_")) return "/pro";
  if (compte.role !== "OPERATEUR") return "/direction";
  return compte.operateur ? "/operateur" : null;
}

/** Aiguillage : chaque compte arrive dans son espace. */
export default function Accueil() {
  const { compte, deconnecter } = useSession();
  const vers = destination(compte);
  useFocusEffect(
    useCallback(() => {
      if (!vers) return;
      // Au tour suivant : l'espace visé vient seulement d'être ouvert par la
      // connexion, une redirection immédiate serait ignorée (écran vide).
      const t = setTimeout(() => router.replace(vers), 0);
      return () => clearTimeout(t);
    }, [vers])
  );
  if (vers) return <View style={{ flex: 1, backgroundColor: c.fond }} />;
  return (
    <View style={{ flex: 1, justifyContent: "center", padding: 24, gap: 16, backgroundColor: c.fond }}>
      <T style={{ textAlign: "center" }}>Ce compte n&apos;est relié à aucune fiche opérateur. Demandez à la direction de le compléter.</T>
      <Bouton genre="contour" onPress={() => void deconnecter()}>Se déconnecter</Bouton>
    </View>
  );
}
