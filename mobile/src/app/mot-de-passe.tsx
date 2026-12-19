import { useState } from "react";
import { api } from "@/lib/api";
import { useSession } from "@/lib/session";
import { c } from "@/lib/theme";
import { Bouton, Champ, T } from "@/ui/base";
import { Lien, Porte } from "@/ui/Porte";

/** Réservé aux particuliers : le serveur n'envoie rien aux autres comptes. */
export default function MotDePasseOublie() {
  const { entrer } = useSession();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [motDePasse, setMotDePasse] = useState("");
  const [envoye, setEnvoye] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);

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
      await api("/api/auth/client/mot-de-passe", { corps: { email }, sansSession: true });
      setCode("");
      setEnvoye(true);
    });
  const changer = () =>
    executer(async () => {
      const { jeton } = await api<{ jeton: string }>("/api/auth/client/reinitialiser", { corps: { email, code, motDePasse }, sansSession: true });
      await entrer(jeton);
    });

  return (
    <Porte
      titre="Mot de passe oublié"
      detail={envoye ? `Si un compte client existe pour ${email.trim()}, un code vient d'y être envoyé.` : "Nous vous envoyons un code par e-mail. Équipe et sociétés : adressez-vous à X Detailing."}
    >
      {envoye ? (
        <>
          <Champ nom="Code reçu" value={code} onChangeText={(t) => setCode(t.replace(/\D/g, "").slice(0, 6))} keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" />
          <Champ nom="Nouveau mot de passe (10 caractères minimum)" value={motDePasse} onChangeText={setMotDePasse} secureTextEntry autoComplete="new-password" textContentType="newPassword" />
        </>
      ) : (
        <Champ nom="E-mail" value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" autoComplete="email" textContentType="username" />
      )}
      {erreur && <T couleur={c.rouge} accessibilityLiveRegion="polite">{erreur}</T>}
      {envoye ? (
        <>
          <Bouton enCours={enCours} inactif={code.length !== 6 || !motDePasse} onPress={() => void changer()}>Changer et me connecter</Bouton>
          <Lien onPress={() => void demander()}>Renvoyer un code</Lien>
        </>
      ) : (
        <Bouton enCours={enCours} inactif={!email.trim()} onPress={() => void demander()}>Recevoir un code</Bouton>
      )}
    </Porte>
  );
}
