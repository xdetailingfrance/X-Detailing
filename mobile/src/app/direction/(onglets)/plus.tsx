import { router } from "expo-router";
import Briefcase from "lucide-react-native/icons/briefcase";
import ChartColumn from "lucide-react-native/icons/chart-column";
import Euro from "lucide-react-native/icons/euro";
import FileText from "lucide-react-native/icons/file-text";
import Network from "lucide-react-native/icons/network";
import Tag from "lucide-react-native/icons/tag";
import Truck from "lucide-react-native/icons/truck";
import { useSession } from "@/lib/session";
import type { Role } from "@/lib/types";
import { Identite, Ligne, Liste, Page, Rubrique } from "@/ui/base";
import { LigneDeconnexion } from "@/ui/Compte";
import { LigneNotifications } from "@/ui/Notifications";

const ROLES: Partial<Record<Role, string>> = { OWNER: "Direction", RESPONSABLE: "Responsable", COMMERCIAL: "Commercial", COMPTABLE: "Comptable" };

export default function Plus() {
  const { compte } = useSession();
  if (!compte) return null;
  const peut = (p: string) => compte.permissions.includes(p);
  const gestion = [
    peut("devis") && <Ligne key="d" icone={FileText} titre="Devis" detail="Créer, envoyer, relancer" onPress={() => router.push("/direction/devis")} />,
    peut("finances") && <Ligne key="f" icone={Euro} titre="Factures" detail="Ouvrir, renvoyer, suivre les paiements" onPress={() => router.push("/direction/factures")} />,
    peut("finances") && <Ligne key="s" icone={ChartColumn} titre="Statistiques" detail="CA, encaissements, panier moyen" onPress={() => router.push("/direction/statistiques")} />,
    peut("pro") && <Ligne key="c" icone={Briefcase} titre="Contrats pro" detail="Nouvelle société, contrat et prix" onPress={() => router.push("/direction/contrats")} />,
    peut("tarifs") && <Ligne key="p" icone={Tag} titre="Promotions" detail="Lancer ou suspendre une opération" onPress={() => router.push("/direction/promotions")} />,
    peut("reseau") && <Ligne key="r" icone={Network} titre="Réseau" detail="Secteurs et licenciés" onPress={() => router.push("/direction/reseau")} />,
  ];
  return (
    <Page entete={<Identite nom={[compte.operateur?.prenom, compte.operateur?.nom].filter(Boolean).join(" ") || compte.nom || compte.email} detail={ROLES[compte.role]} />}>
      <Rubrique>Gestion</Rubrique>
      <Liste>{gestion}</Liste>
      <Rubrique>Compte</Rubrique>
      <Liste>
        {[
          compte.operateur && compte.role !== "COMPTABLE" && <Ligne key="o" icone={Truck} titre="Ma tournée" detail="Passer à l'espace opérateur" onPress={() => router.replace("/operateur")} />,
          <LigneNotifications key="n" />, <LigneDeconnexion key="q" />,
        ]}
      </Liste>
    </Page>
  );
}
