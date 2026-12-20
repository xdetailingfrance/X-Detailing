import { router } from "expo-router";
import CalendarDays from "lucide-react-native/icons/calendar-days";
import ChevronLeft from "lucide-react-native/icons/chevron-left";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import { useState } from "react";
import { View } from "react-native";
import { cleJour, decalerJour, jourLong, jourMois, midi } from "@/lib/format";
import { useRequete } from "@/lib/requete";
import { c } from "@/lib/theme";
import { BoutonIcone, Etat, GrandTitre, Liste, Page, T, Titre, Vide } from "@/ui/base";
import { LigneRendezVous } from "@/ui/rdv";
import type { Tournee } from "./index";

export default function Semaine() {
  const [jour, setJour] = useState(cleJour());
  const { donnees, erreur, chargement, recharger } = useRequete<Tournee>(`/api/operateur/tournee?semaine=${jour}`, true);
  const jours = donnees ? Array.from({ length: 7 }, (_, i) => decalerJour(donnees.lundi, i)) : [];
  return (
    <Page rafraichir={() => void recharger()} enCours={chargement} entete={<GrandTitre>Semaine</GrandTitre>}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <BoutonIcone icone={ChevronLeft} label="Semaine précédente" onPress={() => setJour(decalerJour(jour, -7))} />
        <T poids="demi">{donnees ? `${jourMois(midi(donnees.lundi))} – ${jourMois(midi(decalerJour(donnees.lundi, 6)))}` : " "}</T>
        <BoutonIcone icone={ChevronRight} label="Semaine suivante" onPress={() => setJour(decalerJour(jour, 7))} />
      </View>
      <Etat erreur={erreur} vide={!donnees} reessayer={() => void recharger()} />
      {donnees?.rendezVous.length === 0 && <Vide icone={CalendarDays} titre="Semaine libre">Aucun rendez-vous prévu.</Vide>}
      {jours.map((j) => {
        const liste = donnees!.rendezVous.filter((r) => cleJour(r.dateHeure) === j);
        if (liste.length === 0) return null;
        return (
          <View key={j} style={{ gap: 10 }}>
            <Titre>{jourLong(midi(j))}</Titre>
            <Liste>
              {liste.map((r) => (
                <LigneRendezVous key={r.id} rdv={{ ...r, operateur: null }} couleur={r.pro ? c.orange : c.encre} onPress={() => router.push(`/operateur/rdv/${r.id}`)} />
              ))}
            </Liste>
          </View>
        );
      })}
    </Page>
  );
}
