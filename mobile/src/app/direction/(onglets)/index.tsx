import { router } from "expo-router";
import ChartColumn from "lucide-react-native/icons/chart-column";
import Clock from "lucide-react-native/icons/clock";
import Euro from "lucide-react-native/icons/euro";
import { useEffect } from "react";
import { Pressable, View } from "react-native";
import { euros, jourLong, pluriel } from "@/lib/format";
import { surReception } from "@/lib/notifications";
import { useRequete } from "@/lib/requete";
import { useSession } from "@/lib/session";
import { c } from "@/lib/theme";
import type { LigneRdv } from "@/lib/types";
import { Bouton, Carte, Chiffre, EnTete, Etat, Ligne, Liste, Page, T, Titre, Vide } from "@/ui/base";
import type { Tournee } from "../../operateur/(onglets)";
import { CarteDemande } from "@/ui/Demandes";
import { LigneRendezVous } from "@/ui/rdv";
import { Cloche, ProposerNotifications } from "@/ui/Notifications";

type Accueil = {
  aConfirmer: number;
  duJour: LigneRdv[];
  finances: { periode: string; caRealise: number; caReserve: number; nbTermines: number; resteARecevoir: number } | null;
};

export default function AccueilDirection() {
  const { compte } = useSession();
  const { donnees, erreur, chargement, recharger } = useRequete<Accueil>("/api/direction/accueil", true);
  // Le patron qui lave lui-même : les demandes lui arrivent en premier.
  const { donnees: tournee, recharger: relire } = useRequete<Tournee>(compte?.operateur ? "/api/operateur/tournee" : null);
  useEffect(() => surReception(() => void relire()), [relire]);
  const f = donnees?.finances;
  return (
    <Page
      rafraichir={() => { void recharger(); void relire(); }}
      enCours={chargement}
      entete={<EnTete surtitre={jourLong(new Date().toISOString())} titre={`Bonjour ${compte?.nom ?? ""}`.trim()} droite={<Cloche />} />}
    >
      <Etat erreur={erreur} vide={!donnees} reessayer={() => void recharger()} />
      <ProposerNotifications />
      {tournee?.demandes?.map((d) => <CarteDemande key={d.id} demande={d} />)}
      {donnees && (
        <>
          {donnees.aConfirmer > 0 && (
            <Carte style={{ padding: 0 }}>
              <Ligne icone={Clock} ton="jaune" titre={`${pluriel(donnees.aConfirmer, "réservation")} à confirmer`} detail="Les clients attendent votre réponse." onPress={() => router.navigate(`/direction/reservations?statut=EN_ATTENTE&appel=${Date.now()}`)} />
            </Carte>
          )}
          {f && (
            <View style={{ flexDirection: "row", gap: 13 }}>
              <Chiffre icone={ChartColumn} titre="CA réalisé" valeur={euros(f.caRealise, 0)} detail={`${f.periode} · ${euros(f.caReserve, 0)} à venir`} onPress={() => router.push("/direction/statistiques")} />
              <Chiffre icone={Euro} titre="Reste à recevoir" valeur={euros(f.resteARecevoir, 0)} detail="prestations terminées" onPress={() => router.push("/direction/factures")} />
            </View>
          )}
          <Titre droite={<Pressable hitSlop={12} accessibilityRole="button" onPress={() => router.navigate("/direction/planning")}><T poids="demi" couleur={c.accent}>Voir le planning</T></Pressable>}>
            Aujourd&apos;hui
          </Titre>
          {donnees.duJour.length === 0 ? <Vide>Aucun rendez-vous aujourd&apos;hui.</Vide> : (
            <Liste>
              {donnees.duJour.map((r) => <LigneRendezVous key={r.id} rdv={r} couleur={r.pro ? c.orange : c.accent} onPress={() => router.push(`/direction/rdv/${r.id}`)} />)}
            </Liste>
          )}
          <Bouton genre="accent" onPress={() => router.push("/direction/nouveau")}>Nouveau rendez-vous</Bouton>
        </>
      )}
    </Page>
  );
}
