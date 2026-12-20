import { router } from "expo-router";
import Bell from "lucide-react-native/icons/bell";
import CalendarCheck from "lucide-react-native/icons/calendar-check";
import CalendarX from "lucide-react-native/icons/calendar-x";
import FileText from "lucide-react-native/icons/file-text";
import MessageSquare from "lucide-react-native/icons/message-square";
import Sparkles from "lucide-react-native/icons/sparkles";
import Truck from "lucide-react-native/icons/truck";
import Wallet from "lucide-react-native/icons/wallet";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { api } from "@/lib/api";
import { cleJour, heure, jourCourt, majuscule } from "@/lib/format";
import { ecranDuLien } from "@/lib/liens";
import { poserPastille } from "@/lib/notifications";
import { useSession } from "@/lib/session";
import { c } from "@/lib/theme";
import { Barre, Etat, Liste, Page, T, Touche, Vide, type Icone } from "@/ui/base";
import { ProposerNotifications, useNotifications, type Notification } from "@/ui/Notifications";

const ICONES: [RegExp, Icone][] = [
  [/ANNULE|RETIRE/, CalendarX],
  [/MESSAGE/, MessageSquare],
  [/ROUTE|PROCHE|LAVAGE_ARRIVE/, Truck],
  [/SOLDE|PAYE|REGLEMENT/, Wallet],
  [/FACTURE|DEVIS|CONTRAT|RELEVE/, FileText],
  [/PRET|TERMINE|DEMARREE/, Sparkles],
  [/CONFIRME|RAPPEL|ATTRIBUE|DEPLACE|RDV|TOURNEE/, CalendarCheck],
];
const quand = (date: string) => (cleJour(date) === cleJour() ? heure(date) : majuscule(jourCourt(date)));

export default function Notifications() {
  const { compte } = useSession();
  const { donnees, erreur, chargement, recharger } = useNotifications();
  // Les pastilles restent visibles pendant la lecture ; le serveur, lui, les solde aussitôt.
  const [neuves, setNeuves] = useState<string[]>([]);
  const aLire = (donnees?.notifications ?? []).filter((n) => !n.lu && !neuves.includes(n.id)).map((n) => n.id);
  if (aLire.length > 0) setNeuves([...neuves, ...aLire]);
  useEffect(() => {
    if (!donnees?.nonLues) return;
    void api("/api/auth/notifications", { methode: "POST" }).then(() => poserPastille(0), () => {});
  }, [donnees]);

  if (!compte) return null;
  const ligne = (n: Notification) => {
    const ecran = ecranDuLien(n.lien, compte);
    const Ic = ICONES.find(([motif]) => motif.test(n.type))?.[1] ?? Bell;
    const neuve = neuves.includes(n.id);
    return (
      <Touche key={n.id} disabled={!ecran} onPress={() => ecran && router.push(ecran)} accessibilityLabel={`${neuve ? "Nouveau : " : ""}${n.titre}. ${n.corps ?? ""}`} style={{ flexDirection: "row", gap: 14, padding: 16 }}>
        <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: neuve ? c.encre : c.surface, alignItems: "center", justifyContent: "center" }}><Ic color={neuve ? "#fff" : c.encre} size={20} /></View>
        <View style={{ flex: 1, gap: 2 }}>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <T poids={neuve ? "gras" : "moyen"} style={{ flex: 1 }}>{n.titre}</T>
            <T taille={13} couleur={c.gris} style={{ lineHeight: 22 }}>{quand(n.createdAt)}</T>
          </View>
          {!!n.corps && <T taille={15} couleur={c.gris}>{n.corps}</T>}
        </View>
      </Touche>
    );
  };
  return (
    <Page barre={<Barre titre="Notifications" />} rafraichir={() => void recharger()} enCours={chargement}>
      <ProposerNotifications />
      <Etat erreur={erreur} vide={!donnees} reessayer={() => void recharger()} />
      {donnees && (donnees.notifications.length === 0
        ? <Vide icone={Bell} titre="Rien pour l'instant">Les nouvelles de vos rendez-vous arriveront ici.</Vide>
        : <Liste>{donnees.notifications.map(ligne)}</Liste>)}
    </Page>
  );
}
