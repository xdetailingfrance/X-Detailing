import { router, useLocalSearchParams } from "expo-router";
import CalendarX from "lucide-react-native/icons/calendar-x";
import { useState } from "react";
import { View } from "react-native";
import { avertir, confirmer } from "@/lib/actions";
import { api } from "@/lib/api";
import { duree, finDe, heure, jourLong } from "@/lib/format";
import { useRequete } from "@/lib/requete";
import { c } from "@/lib/theme";
import { CATEGORIES, type DemandeLavage } from "@/lib/types";
import { vibrer } from "@/lib/vibrer";
import { Barre, Bouton, Encart, Etat, Info, Page, retour, T, Vide } from "@/ui/base";

type Lecture = DemandeLavage | { id: string; etat: "A_MOI" | "PRISE" | "CLOSE" };

/** Ouvert depuis la notification : premier arrivé, premier servi. */
export default function Demande() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { donnees: d, erreur, chargement, recharger } = useRequete<Lecture>(`/api/operateur/demandes/${id}`);
  const [enCours, setEnCours] = useState<"oui" | "non" | null>(null);

  const repondre = async (accepter: boolean) => {
    if (enCours) return;
    if (!accepter && !(await confirmer("Laisser ce lavage ?", "Il est proposé aux autres laveurs.", "Je ne peux pas"))) return;
    setEnCours(accepter ? "oui" : "non");
    try {
      await api(`/api/operateur/demandes/${id}`, { corps: { accepter } });
      if (!accepter) return retour();
      vibrer.succes();
      router.replace(`/operateur/rdv/${id}`);
    } catch (e) {
      avertir(accepter ? "Lavage non attribué" : "Réponse non envoyée", e instanceof Error ? e.message : undefined);
      await recharger();
      setEnCours(null);
    }
  };

  const libre = d?.etat === "LIBRE" ? d : null;
  return (
    <Page
      barre={<Barre titre="Demande de lavage" />}
      rafraichir={() => void recharger()}
      enCours={chargement}
      pied={libre ? (
        <>
          <Bouton enCours={enCours === "oui"} onPress={() => void repondre(true)}>Je prends ce lavage</Bouton>
          <Bouton genre="pale" enCours={enCours === "non"} onPress={() => void repondre(false)}>Je ne peux pas</Bouton>
        </>
      ) : d?.etat === "A_MOI" ? <Bouton onPress={() => router.replace(`/operateur/rdv/${id}`)}>Ouvrir le rendez-vous</Bouton> : undefined}
    >
      <Etat erreur={erreur} vide={!d} reessayer={() => void recharger()} />
      {d?.etat === "A_MOI" && <T poids="gras" taille={28}>Ce lavage est à vous.</T>}
      {d?.etat === "PRISE" && <Vide icone={CalendarX} titre="Déjà pris">Un collègue a accepté ce lavage avant vous.</Vide>}
      {d?.etat === "CLOSE" && <Vide icone={CalendarX} titre="Plus à prendre">Ce lavage n&apos;est plus proposé, ou vous avez déjà un rendez-vous à cette heure.</Vide>}
      {libre && (
        <>
          <View style={{ gap: 4 }}>
            <T poids="gras" taille={32} accessibilityRole="header">{`Lavage à ${libre.ville}`}</T>
            <T poids="demi" taille={18}>{jourLong(libre.dateHeure)}</T>
            <T taille={17} couleur={c.gris}>{`De ${heure(libre.dateHeure)} à ${finDe(libre.dateHeure, libre.dureeMinutes)}`}</T>
          </View>
          <View style={{ gap: 14, borderTopWidth: 1, borderColor: c.trait, paddingTop: 18 }}>
            <Info nom="Formule" valeur={libre.prestation} />
            {libre.options.length > 0 && <Info nom="Options" valeur={libre.options.join("\n")} />}
            <Info nom="Durée" valeur={duree(libre.dureeMinutes)} />
            <Info nom="Véhicule" valeur={libre.vehicule ?? CATEGORIES.find((k) => k.valeur === libre.categorie)?.libelle ?? "Non précisé"} />
            <Info nom="Secteur" valeur={[libre.codePostal, libre.ville].filter(Boolean).join(" ")} />
            {libre.distanceKm != null && <Info nom="De chez vous" valeur={`environ ${libre.distanceKm} km`} />}
          </View>
          {libre.elargirAt && <Encart ton="accent">{`Vous êtes prévenu en premier. Sans réponse de votre part, les autres laveurs le sont à ${heure(libre.elargirAt)}.`}</Encart>}
          <T taille={14} couleur={c.gris}>L&apos;adresse exacte et le téléphone du client s&apos;affichent une fois le lavage accepté.</T>
        </>
      )}
    </Page>
  );
}
