import { router, usePathname, type Href } from "expo-router";
import { useEffect } from "react";
import { View } from "react-native";
import { useSession } from "@/lib/session";
import { c } from "@/lib/theme";
import type { Compte } from "@/lib/types";
import { Bouton, T } from "@/ui/base";

function destination(compte: Compte | null | undefined): Href | null {
  if (!compte) return "/bienvenue";
  if (compte.role === "CLIENT") return "/client";
  if (compte.role.startsWith("PRO_")) return "/pro";
  if (compte.role !== "OPERATEUR") return "/direction";
  return compte.operateur ? "/operateur" : null;
}

/** Aiguillage : chaque compte arrive dans son espace. */
export default function Accueil() {
  const { compte, deconnecter } = useSession();
  const vers = destination(compte);
  const ici = usePathname() === "/";
  useEffect(() => {
    if (!vers || !ici) return;
    // L'espace visé vient seulement d'être ouvert par la connexion : une
    // redirection trop tôt est ignorée, et l'événement de focus peut manquer
    // quand plusieurs écrans se ferment d'un coup. On insiste donc tant que
    // l'adresse n'a pas changé, sinon l'écran resterait vide.
    const t = setInterval(() => router.replace(vers), 60);
    return () => clearInterval(t);
  }, [vers, ici]);
  if (vers) return <View style={{ flex: 1, backgroundColor: c.fond }} />;
  return (
    <View style={{ flex: 1, justifyContent: "center", padding: 24, gap: 16, backgroundColor: c.fond }}>
      <T style={{ textAlign: "center" }}>Ce compte n&apos;est relié à aucune fiche opérateur. Demandez à la direction de le compléter.</T>
      <Bouton genre="contour" onPress={() => void deconnecter()}>Se déconnecter</Bouton>
    </View>
  );
}
