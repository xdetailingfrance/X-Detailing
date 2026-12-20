import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
// Déclare la tâche de position dès le lancement : le système peut réveiller
// l'application en arrière-plan sans passer par un écran.
import "@/lib/trajet";
import { SessionProvider, useSession } from "@/lib/session";
import { c } from "@/lib/theme";
import { Etat } from "@/ui/base";
import { BrancherNotifications } from "@/ui/Notifications";

void SplashScreen.preventAutoHideAsync();
SplashScreen.setOptions({ fade: true, duration: 300 });
/** On change de monde, pas de page : les espaces se fondent, leurs écrans glissent. */
const FONDU = { animation: "fade" } as const;

function Navigation() {
  const { compte, erreur, recharger } = useSession();
  const pret = compte !== undefined || erreur !== null;
  useEffect(() => {
    if (pret) void SplashScreen.hideAsync();
  }, [pret]);
  if (!pret) return null;
  if (compte === undefined) {
    return (
      <View style={{ flex: 1, justifyContent: "center", padding: 20, backgroundColor: c.fond }}>
        <Etat erreur={erreur} vide reessayer={() => void recharger()} />
      </View>
    );
  }
  const pro = !!compte?.role.startsWith("PRO_");
  const client = compte?.role === "CLIENT";
  return (
    <>
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.fond } }}>
      <Stack.Screen name="index" options={FONDU} />
      <Stack.Protected guard={!compte}>
        <Stack.Screen name="bienvenue" options={FONDU} />
        <Stack.Screen name="connexion" />
        <Stack.Screen name="inscription" />
        <Stack.Screen name="mot-de-passe" />
      </Stack.Protected>
      <Stack.Protected guard={!!compte?.operateur}>
        <Stack.Screen name="operateur" options={FONDU} />
      </Stack.Protected>
      <Stack.Protected guard={!!compte && !pro && !client && compte.role !== "OPERATEUR"}>
        <Stack.Screen name="direction" options={FONDU} />
      </Stack.Protected>
      {/* Sans compte, on regarde les formules et on prépare sa réservation. */}
      <Stack.Protected guard={!compte || client}>
        <Stack.Screen name="client" options={FONDU} />
      </Stack.Protected>
      <Stack.Protected guard={!!compte}>
        <Stack.Screen name="notifications" />
      </Stack.Protected>
      <Stack.Protected guard={pro}>
        <Stack.Screen name="pro" options={FONDU} />
      </Stack.Protected>
    </Stack>
    {compte && <BrancherNotifications compte={compte} />}
    </>
  );
}

export default function Racine() {
  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <SessionProvider>
        <Navigation />
      </SessionProvider>
    </SafeAreaProvider>
  );
}
