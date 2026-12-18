import { router } from "expo-router";
import Briefcase from "lucide-react-native/icons/briefcase";
import ChartColumn from "lucide-react-native/icons/chart-column";
import Euro from "lucide-react-native/icons/euro";
import FileText from "lucide-react-native/icons/file-text";
import Tag from "lucide-react-native/icons/tag";
import Truck from "lucide-react-native/icons/truck";
import { Image, View } from "react-native";
import { useSession } from "@/lib/session";
import { c } from "@/lib/theme";
import type { Role } from "@/lib/types";
import { Carte, GrandTitre, Ligne, Liste, Page, Rubrique, T } from "@/ui/base";
import { LigneDeconnexion } from "@/ui/Compte";

const ROLES: Partial<Record<Role, string>> = { OWNER: "Direction", RESPONSABLE: "Responsable", COMMERCIAL: "Commercial", COMPTABLE: "Comptable" };

export default function Plus() {
  const { compte } = useSession();
  if (!compte) return null;
  const peut = (p: string) => compte.permissions.includes(p);
  const gestion = [
    peut("devis") && <Ligne key="d" icone={FileText} titre="Devis" detail="Envoyés, acceptés, à relancer" onPress={() => router.push("/direction/devis")} />,
    peut("finances") && <Ligne key="f" icone={Euro} titre="Factures" detail="Émises, payées, en retard" onPress={() => router.push("/direction/factures")} />,
    peut("finances") && <Ligne key="s" icone={ChartColumn} titre="Statistiques" detail="CA, encaissements, panier moyen" onPress={() => router.push("/direction/statistiques")} />,
    peut("pro") && <Ligne key="c" icone={Briefcase} titre="Contrats pro" detail="Sociétés et prochains passages" onPress={() => router.push("/direction/contrats")} />,
    peut("tarifs") && <Ligne key="p" icone={Tag} titre="Promotions" detail="Activer ou suspendre une opération" onPress={() => router.push("/direction/promotions")} />,
  ];
  return (
    <Page entete={<GrandTitre>Plus</GrandTitre>}>
      <Carte style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
        <Image source={require("../../../../assets/logo.png")} style={{ width: 62, height: 50 }} resizeMode="contain" />
        <View style={{ flex: 1 }}>
          <T poids="gras" taille={17}>{[compte.operateur?.prenom, compte.operateur?.nom].filter(Boolean).join(" ") || compte.nom || compte.email}</T>
          <T couleur={c.gris} taille={14}>{ROLES[compte.role] ?? ""}</T>
        </View>
      </Carte>
      <Rubrique>Gestion</Rubrique>
      <Liste>{gestion}</Liste>
      <Rubrique>Compte</Rubrique>
      <Liste>
        {[
          compte.operateur && compte.role !== "COMPTABLE" && <Ligne key="o" icone={Truck} titre="Ma tournée" detail="Passer à l'espace opérateur" onPress={() => router.replace("/operateur")} />,
          <LigneDeconnexion key="q" />,
        ]}
      </Liste>
    </Page>
  );
}
