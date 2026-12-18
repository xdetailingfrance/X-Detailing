import { router } from "expo-router";
import LayoutGrid from "lucide-react-native/icons/layout-grid";
import User from "lucide-react-native/icons/user";
import { useSession } from "@/lib/session";
import { GrandTitre, Ligne, Liste, Page } from "@/ui/base";
import { LigneDeconnexion } from "@/ui/Compte";

export default function Profil() {
  const { compte } = useSession();
  return (
    <Page entete={<GrandTitre>Profil</GrandTitre>}>
      <Liste>
        {[
          <Ligne key="nom" icone={User} titre={`${compte?.operateur?.prenom ?? ""} ${compte?.operateur?.nom ?? ""}`.trim()} detail="Opérateur" />,
          compte?.role !== "OPERATEUR" && <Ligne key="d" icone={LayoutGrid} titre="Espace direction" detail="Planning, réservations, clients" onPress={() => router.replace("/direction")} />,
          <LigneDeconnexion key="q" />,
        ]}
      </Liste>
    </Page>
  );
}
