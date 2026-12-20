import { useState } from "react";
import { View } from "react-native";
import { api } from "@/lib/api";
import { c } from "@/lib/theme";
import type { Lieu } from "@/lib/types";
import { Bouton, Champ, Encart, T } from "@/ui/base";

/** Commune pas encore desservie : on laisse son e-mail, on ne paie rien. */
export function ListeAttente({ lieu, email: connu }: { lieu: Lieu; email?: string }) {
  const [email, setEmail] = useState(connu ?? "");
  const [enCours, setEnCours] = useState(false);
  const [fait, setFait] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  const envoyer = async () => {
    setEnCours(true);
    setErreur(null);
    try {
      await api("/api/reservation/attente", { corps: { email: email.trim(), ville: lieu.ville, codePostal: lieu.codePostal }, sansSession: true });
      setFait(true);
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "Inscription impossible pour le moment.");
    } finally {
      setEnCours(false);
    }
  };

  return (
    <View style={{ gap: 14, marginTop: 8 }} accessibilityLiveRegion="polite">
      <T poids="gras" taille={22}>X Detailing arrive bientôt dans votre ville</T>
      {fait ? (
        <T>{`C'est noté. Vous recevrez un e-mail à l'ouverture à ${lieu.ville}.`}</T>
      ) : (
        <>
          <T couleur={c.gris}>{`Laissez votre e-mail, on vous prévient dès l'ouverture à ${lieu.ville}. Rien à payer.`}</T>
          <Champ nom="Votre e-mail" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="emailAddress" maxLength={160} />
          {erreur && <Encart ton="rouge">{erreur}</Encart>}
          <Bouton enCours={enCours} inactif={!email.trim()} onPress={() => void envoyer()}>Me prévenir</Bouton>
        </>
      )}
    </View>
  );
}
