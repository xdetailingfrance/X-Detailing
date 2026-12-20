import { router } from "expo-router";
import CalendarDays from "lucide-react-native/icons/calendar-days";
import { useState } from "react";
import { View } from "react-native";
import { cleJour, jourLong, midi } from "@/lib/format";
import { useRequete } from "@/lib/requete";
import { c } from "@/lib/theme";
import type { LigneRdv } from "@/lib/types";
import { Etat, GrandTitre, Liste, Page, Titre, Vide } from "@/ui/base";
import { ChoixPeriode, GrilleMois, joursDe, type Vue } from "@/ui/Calendrier";
import { LigneRendezVous } from "@/ui/rdv";
import type { Tournee } from "./index";

const couleur = (r: LigneRdv) => (r.pro ? c.orange : c.accent);

export default function PlanningOperateur() {
  const [jour, setJour] = useState(cleJour());
  const [vue, setVue] = useState<Vue>("semaine");
  const jours = joursDe(vue, jour);
  const { donnees, erreur, chargement, recharger } = useRequete<Tournee>(`/api/operateur/tournee?du=${jours[0]}&jours=${jours.length}`, true);
  const rdvs = donnees?.rendezVous ?? [];
  const lignes = (j: string) => rdvs.filter((r) => cleJour(r.dateHeure) === j);
  const liste = (j: string) => (
    <Liste>
      {lignes(j).map((r) => <LigneRendezVous key={r.id} rdv={{ ...r, operateur: null }} couleur={couleur(r)} onPress={() => router.push(`/operateur/rdv/${r.id}`)} />)}
    </Liste>
  );
  return (
    <Page rafraichir={() => void recharger()} enCours={chargement} entete={<GrandTitre>Planning</GrandTitre>}>
      <ChoixPeriode vue={vue} jour={jour} onVue={setVue} onJour={setJour} />
      <Etat erreur={erreur} vide={!donnees} reessayer={() => void recharger()} />
      {donnees && vue === "mois" && (
        <>
          <GrilleMois jour={jour} rdvs={rdvs} couleur={couleur} onJour={setJour} />
          <Titre>{jourLong(midi(jour))}</Titre>
          {lignes(jour).length === 0 ? <Vide>Aucun rendez-vous.</Vide> : liste(jour)}
        </>
      )}
      {donnees && vue !== "mois" && rdvs.length === 0 && <Vide icone={CalendarDays} titre={vue === "jour" ? "Journée libre" : "Semaine libre"}>Aucun rendez-vous prévu.</Vide>}
      {vue === "jour" && rdvs.length > 0 && liste(jour)}
      {vue === "semaine" && jours.filter((j) => lignes(j).length > 0).map((j) => (
        <View key={j} style={{ gap: 10 }}>
          <Titre>{jourLong(midi(j))}</Titre>
          {liste(j)}
        </View>
      ))}
    </Page>
  );
}
