import { router } from "expo-router";
import { useState } from "react";
import { Linking } from "react-native";
import { api, BASE } from "@/lib/api";
import { useSession } from "@/lib/session";
import { c } from "@/lib/theme";
import { Bouton, Champ, T } from "@/ui/base";
import { Lien, Porte } from "@/ui/Porte";

export default function Inscription() {
  const { entrer } = useSession();
  const [f, setF] = useState({ prenom: "", nom: "", telephone: "", email: "", motDePasse: "" });
  const [code, setCode] = useState("");
  const [envoye, setEnvoye] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);
  const champ = (cle: keyof typeof f) => ({ value: f[cle], onChangeText: (t: string) => setF((p) => ({ ...p, [cle]: t })) });
  const complet = Object.values(f).every((v) => v.trim());

  const executer = async (action: () => Promise<void>) => {
    if (enCours) return;
    setEnCours(true);
    setErreur(null);
    try {
      await action();
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "Une erreur est survenue.");
    } finally {
      setEnCours(false);
    }
  };
  const demander = () =>
    executer(async () => {
      await api("/api/auth/client/inscription", { corps: f, sansSession: true });
      setCode("");
      setEnvoye(true);
    });
  const confirmer = () =>
    executer(async () => {
      const { jeton } = await api<{ jeton: string }>("/api/auth/client/confirmer", { corps: { email: f.email, code }, sansSession: true });
      await entrer(jeton);
    });

  if (envoye) {
    return (
      <Porte key="code" titre="Vérifiez vos e-mails" detail={`Un code à 6 chiffres vient de partir vers ${f.email.trim()}. Pensez aux indésirables.`} bas={<Lien onPress={() => setEnvoye(false)}>Modifier mes informations</Lien>}>
        <Champ nom="Code reçu" value={code} onChangeText={(t) => setCode(t.replace(/\D/g, "").slice(0, 6))} keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" autoFocus style={{ fontSize: 24, letterSpacing: 8, textAlign: "center" }} />
        {erreur && <T couleur={c.rouge} accessibilityLiveRegion="polite">{erreur}</T>}
        <Bouton enCours={enCours} inactif={code.length !== 6} onPress={() => void confirmer()}>Confirmer</Bouton>
        <Lien onPress={() => void demander()}>Renvoyer un code</Lien>
      </Porte>
    );
  }
  return (
    <Porte titre="Créer mon compte" detail="Pour réserver et retrouver tous vos lavages" bas={<Lien onPress={() => router.replace("/connexion")}>Déjà un compte ? Se connecter</Lien>}>
      <Champ nom="Prénom" autoCapitalize="words" autoComplete="given-name" textContentType="givenName" maxLength={60} {...champ("prenom")} />
      <Champ nom="Nom" autoCapitalize="words" autoComplete="family-name" textContentType="familyName" maxLength={60} {...champ("nom")} />
      <Champ nom="Téléphone" keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" maxLength={20} {...champ("telephone")} />
      <Champ nom="E-mail" keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="username" {...champ("email")} />
      <Champ nom="Mot de passe (10 caractères minimum)" secureTextEntry autoComplete="new-password" textContentType="newPassword" {...champ("motDePasse")} />
      {erreur && <T couleur={c.rouge} accessibilityLiveRegion="polite">{erreur}</T>}
      <Bouton enCours={enCours} inactif={!complet} onPress={() => void demander()}>Continuer</Bouton>
      <T taille={13} couleur={c.gris} style={{ textAlign: "center" }}>
        En continuant, vous acceptez les{" "}
        <T taille={13} poids="demi" couleur={c.encre} accessibilityRole="link" onPress={() => void Linking.openURL(`${BASE}/conditions-generales`)}>conditions générales</T>{" "}et la{" "}
        <T taille={13} poids="demi" couleur={c.encre} accessibilityRole="link" onPress={() => void Linking.openURL(`${BASE}/confidentialite`)}>politique de confidentialité</T>.
      </T>
    </Porte>
  );
}
