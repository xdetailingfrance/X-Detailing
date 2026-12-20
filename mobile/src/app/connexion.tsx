import { router } from "expo-router";
import { useRef, useState, type ComponentRef } from "react";
import type { TextInput } from "react-native";
import { ouvrir } from "@/lib/actions";
import { BASE } from "@/lib/api";
import { useSession } from "@/lib/session";
import { c } from "@/lib/theme";
import { Bouton, Champ, T } from "@/ui/base";
import { Lien, Porte } from "@/ui/Porte";

export default function Connexion() {
  const { connecter } = useSession();
  const [email, setEmail] = useState("");
  const [motDePasse, setMotDePasse] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);
  const suivant = useRef<ComponentRef<typeof TextInput>>(null);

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
    <Porte titre="Connexion" detail="Clients, sociétés et équipe X Detailing" bas={<Lien onPress={() => router.replace("/inscription")}>Pas encore de compte ? Créer le mien</Lien>}>
      <Champ nom="E-mail" value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" autoComplete="email" textContentType="username" returnKeyType="next" submitBehavior="submit" onSubmitEditing={() => suivant.current?.focus()} />
      <Champ ref={suivant} nom="Mot de passe" value={motDePasse} onChangeText={setMotDePasse} secureTextEntry autoComplete="current-password" textContentType="password" returnKeyType="go" onSubmitEditing={() => void valider()} />
      {erreur && <T couleur={c.rouge} accessibilityLiveRegion="polite">{erreur}</T>}
      <Bouton onPress={() => void valider()} enCours={enCours} inactif={!email.trim() || !motDePasse}>Se connecter</Bouton>
      <Lien onPress={() => router.push("/mot-de-passe")}>Mot de passe oublié ?</Lien>
      <Lien onPress={() => ouvrir(`${BASE}/licence`, "Aucun navigateur disponible.")}>Devenir licencié X Detailing</Lien>
    </Porte>
  );
}
