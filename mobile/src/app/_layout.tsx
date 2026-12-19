import { Inter_400Regular } from "@expo-google-fonts/inter/400Regular";
import { Inter_500Medium } from "@expo-google-fonts/inter/500Medium";
import { Inter_600SemiBold } from "@expo-google-fonts/inter/600SemiBold";
import { Inter_700Bold } from "@expo-google-fonts/inter/700Bold";
import { Inter_800ExtraBold } from "@expo-google-fonts/inter/800ExtraBold";
import { Manrope_400Regular } from "@expo-google-fonts/manrope/400Regular";
import { Manrope_500Medium } from "@expo-google-fonts/manrope/500Medium";
import { Manrope_600SemiBold } from "@expo-google-fonts/manrope/600SemiBold";
import { Manrope_700Bold } from "@expo-google-fonts/manrope/700Bold";
import { Manrope_800ExtraBold } from "@expo-google-fonts/manrope/800ExtraBold";
import { useFonts } from "expo-font";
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
import { c, HabillageClient } from "@/lib/theme";
import { Etat } from "@/ui/base";

void SplashScreen.preventAutoHideAsync();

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
    <HabillageClient.Provider value={!compte || client}>
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.fond } }}>
      <Stack.Screen name="index" />
      <Stack.Protected guard={!compte}>
        <Stack.Screen name="bienvenue" />
        <Stack.Screen name="connexion" />
        <Stack.Screen name="inscription" />
        <Stack.Screen name="mot-de-passe" />
      </Stack.Protected>
      <Stack.Protected guard={!!compte?.operateur}>
        <Stack.Screen name="operateur" />
      </Stack.Protected>
      <Stack.Protected guard={!!compte && !pro && !client && compte.role !== "OPERATEUR"}>
        <Stack.Screen name="direction" />
      </Stack.Protected>
      {/* Sans compte, on regarde les formules et on prépare sa réservation. */}
      <Stack.Protected guard={!compte || client}>
        <Stack.Screen name="client" />
      </Stack.Protected>
      <Stack.Protected guard={pro}>
        <Stack.Screen name="pro" />
      </Stack.Protected>
    </Stack>
    </HabillageClient.Provider>
  );
}

export default function Racine() {
  const [polices, echec] = useFonts({
    Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, Inter_800ExtraBold,
    Manrope_400Regular, Manrope_500Medium, Manrope_600SemiBold, Manrope_700Bold, Manrope_800ExtraBold,
  });
  // Une police absente ne doit pas bloquer l'ouverture.
  if (!polices && !echec) return null;
  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <SessionProvider>
        <Navigation />
      </SessionProvider>
    </SafeAreaProvider>
  );
}
