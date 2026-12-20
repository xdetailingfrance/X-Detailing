import FileText from "lucide-react-native/icons/file-text";
import ShieldCheck from "lucide-react-native/icons/shield-check";
import Trash2 from "lucide-react-native/icons/trash-2";
import { useState } from "react";
import { Linking, View } from "react-native";
import { avertir, confirmer } from "@/lib/actions";
import { api, BASE } from "@/lib/api";
import { useSession } from "@/lib/session";
import { Bouton, Carte, Champ, Identite, Ligne, Liste, Page, Rubrique, T } from "@/ui/base";
import { LigneDeconnexion } from "@/ui/Compte";
import { Invite } from "@/ui/Invite";
import { LigneNotifications } from "@/ui/Notifications";

export default function Profil() {
  const { compte } = useSession();
  // La clé relit les coordonnées quand un compte vient d'être ouvert.
  return compte ? <MonCompte key={compte.email} /> : <Invite titre="Profil" texte="Avec un compte, vous payez votre acompte, suivez le camion en direct et retrouvez vos factures." />;
}

function MonCompte() {
  const { compte, recharger, deconnecter } = useSession();
  const depart = compte?.client ?? { prenom: "", nom: "", telephone: "" };
  const [f, setF] = useState(depart);
  const [suppression, setSuppression] = useState(false);
  const [motDePasse, setMotDePasse] = useState("");
  const [enCours, setEnCours] = useState(false);
  const champ = (cle: keyof typeof f) => ({ value: f[cle], onChangeText: (t: string) => setF((p) => ({ ...p, [cle]: t })) });
  const modifie = (Object.keys(f) as (keyof typeof f)[]).some((k) => f[k].trim() !== depart[k]);

  const enregistrer = async () => {
    setEnCours(true);
    try {
      await api("/api/client/compte", { methode: "PATCH", corps: f });
      await recharger();
      avertir("C'est enregistré");
    } catch (e) {
      avertir("Non enregistré", e instanceof Error ? e.message : undefined);
    } finally {
      setEnCours(false);
    }
  };
  const supprimer = async () => {
    if (!(await confirmer("Supprimer votre compte ?", "C'est définitif. Un lavage déjà réservé reste prévu.", "Supprimer", true))) return;
    setEnCours(true);
    try {
      await api("/api/client/compte", { methode: "DELETE", corps: { motDePasse } });
      await deconnecter();
    } catch (e) {
      avertir("Compte non supprimé", e instanceof Error ? e.message : undefined);
      setEnCours(false);
    }
  };

  return (
    <Page entete={<Identite nom={[depart.prenom, depart.nom].filter(Boolean).join(" ") || "Profil"} detail={compte?.email} />}>
      <Rubrique>Mes coordonnées</Rubrique>
      <View style={{ gap: 16 }}>
        <Champ nom="Prénom" autoCapitalize="words" maxLength={60} {...champ("prenom")} />
        <Champ nom="Nom" autoCapitalize="words" maxLength={60} {...champ("nom")} />
        <Champ nom="Téléphone" keyboardType="phone-pad" maxLength={20} {...champ("telephone")} />
        {modifie && <Bouton enCours={enCours} onPress={() => void enregistrer()}>Enregistrer</Bouton>}
      </View>
      <Rubrique>Compte</Rubrique>
      <Liste>
        {[
          <LigneNotifications key="n" />,
          <Ligne key="c" icone={FileText} titre="Conditions générales" onPress={() => void Linking.openURL(`${BASE}/conditions-generales`)} />,
          <Ligne key="p" icone={ShieldCheck} titre="Confidentialité" onPress={() => void Linking.openURL(`${BASE}/confidentialite`)} />,
          <LigneDeconnexion key="d" sansEmail />,
          <Ligne key="s" icone={Trash2} ton="rouge" titre="Supprimer mon compte" onPress={() => setSuppression(!suppression)} />,
        ]}
      </Liste>
      {suppression && (
        <Carte style={{ gap: 14 }}>
          <T>Votre accès à l&apos;application sera effacé. X Detailing conserve les factures et le dossier des lavages réalisés, comme la loi le demande pour sa comptabilité.</T>
          <Champ nom="Votre mot de passe, pour confirmer" value={motDePasse} onChangeText={setMotDePasse} secureTextEntry autoComplete="current-password" textContentType="password" />
          <Bouton genre="danger" enCours={enCours} inactif={!motDePasse} onPress={() => void supprimer()}>Supprimer définitivement</Bouton>
        </Carte>
      )}
    </Page>
  );
}
