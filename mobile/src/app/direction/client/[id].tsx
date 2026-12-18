import { router, useLocalSearchParams } from "expo-router";
import Car from "lucide-react-native/icons/car";
import Mail from "lucide-react-native/icons/mail";
import MapPin from "lucide-react-native/icons/map-pin";
import MessageSquare from "lucide-react-native/icons/message-square";
import Phone from "lucide-react-native/icons/phone";
import { View } from "react-native";
import { appeler, ecrireMail, ecrireSms, itineraire } from "@/lib/actions";
import { useRequete } from "@/lib/requete";
import { usePermission } from "@/lib/session";
import { c } from "@/lib/theme";
import type { Categorie, LigneRdv } from "@/lib/types";
import { Barre, Bouton, Etat, Ligne, Liste, Page, Pastille, Rubrique, T } from "@/ui/base";
import { LigneRendezVous } from "@/ui/rdv";

export type FicheClient = {
  id: string; nom: string; pro: boolean; contact: string; telephone: string; email: string | null;
  adresses: { id: string; adresse: string; ville: string; codePostal: string | null }[];
  vehicules: { id: string; nom: string | null; categorie: Categorie; immatriculation: string | null }[];
  rendezVous: LigneRdv[];
};

export default function Client() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { donnees: x, erreur, chargement, recharger } = useRequete<FicheClient>(`/api/direction/clients/${id}`);
  const planning = usePermission("planning");
  if (!x) return <Page entete={<Barre titre="Client" />}><Etat erreur={erreur} vide reessayer={() => void recharger()} /></Page>;
  return (
    <Page
      rafraichir={() => void recharger()}
      enCours={chargement}
      entete={<Barre titre="Client" />}
      // Un professionnel se réserve au tarif de son contrat, depuis son espace.
      pied={planning && !x.pro ? <Bouton onPress={() => router.push(`/direction/nouveau?client=${x.id}`)}>Nouveau rendez-vous</Bouton> : undefined}
    >
      <View style={{ gap: 4, paddingHorizontal: 4 }}>
        <T poids="tresGras" taille={28}>{x.nom}</T>
        {x.pro && <T couleur={c.gris}>{x.contact}</T>}
        {x.pro && <Pastille ton="orange">Pro</Pastille>}
      </View>
      <Liste>
        {[
          <Ligne key="t" icone={Phone} titre={x.telephone} detail="Appeler" onPress={() => void appeler(x.telephone)} />,
          <Ligne key="s" icone={MessageSquare} titre="Écrire un SMS" detail="Depuis votre téléphone" onPress={() => void ecrireSms(x.telephone)} />,
          x.email && <Ligne key="m" icone={Mail} titre={x.email} detail="Écrire un e-mail" onPress={() => void ecrireMail(x.email!)} />,
          ...x.adresses.map((a) => <Ligne key={a.id} icone={MapPin} titre={a.adresse} detail={[a.codePostal, a.ville].filter(Boolean).join(" ")} onPress={() => void itineraire(a)} />),
        ]}
      </Liste>
      {x.vehicules.length > 0 && <Rubrique>Véhicules</Rubrique>}
      {x.vehicules.length > 0 && <Liste>{x.vehicules.map((v) => <Ligne key={v.id} icone={Car} titre={v.nom ?? v.categorie.toLowerCase()} detail={[v.nom && v.categorie.toLowerCase(), v.immatriculation].filter(Boolean).join(" · ")} />)}</Liste>}
      {x.rendezVous.length > 0 && <Rubrique>Rendez-vous</Rubrique>}
      {x.rendezVous.length > 0 && <Liste>{x.rendezVous.map((r) => <LigneRendezVous key={r.id} rdv={r} avecJour couleur={r.pro ? c.orange : c.violet} onPress={() => router.push(`/direction/rdv/${r.id}`)} />)}</Liste>}
    </Page>
  );
}
