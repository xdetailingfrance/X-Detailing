import { StatusBar } from "expo-status-bar";
import { useState } from "react";
import { Image, KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useSession } from "@/lib/session";
import { c } from "@/lib/theme";
import { Bouton, Carte, Champ, T } from "@/ui/base";

export default function Connexion() {
  const { connecter } = useSession();
  const marges = useSafeAreaInsets();
  const [email, setEmail] = useState("");
  const [motDePasse, setMotDePasse] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);

  const valider = async () => {
    if (enCours || !email.trim() || !motDePasse) return;
    setEnCours(true);
    setErreur(null);
    try {
      await connecter(email, motDePasse);
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "Connexion impossible");
      setEnCours(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.nuit }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <StatusBar style="light" />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, justifyContent: "center", padding: 20, paddingTop: marges.top + 20, paddingBottom: marges.bottom + 20, gap: 28 }}>
        <Image source={require("../../assets/logo.png")} style={{ width: 210, height: 170, alignSelf: "center" }} resizeMode="contain" accessibilityLabel="X Detailing" />
        <Carte style={{ gap: 16, padding: 20 }}>
          <View>
            <T poids="tresGras" taille={24} accessibilityRole="header">Connexion</T>
            <T couleur={c.gris} taille={14}>Équipe X Detailing et clients professionnels</T>
          </View>
          <Champ nom="E-mail" value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" autoComplete="email" textContentType="username" returnKeyType="next" />
          <Champ nom="Mot de passe" value={motDePasse} onChangeText={setMotDePasse} secureTextEntry autoComplete="current-password" textContentType="password" returnKeyType="go" onSubmitEditing={() => void valider()} />
          {erreur && <T couleur={c.rouge} accessibilityLiveRegion="polite">{erreur}</T>}
          <Bouton onPress={() => void valider()} enCours={enCours} inactif={!email.trim() || !motDePasse}>Se connecter</Bouton>
        </Carte>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
