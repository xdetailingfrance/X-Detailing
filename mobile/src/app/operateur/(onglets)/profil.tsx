import { router } from "expo-router";
import LayoutGrid from "lucide-react-native/icons/layout-grid";
import { useSession } from "@/lib/session";
import { Identite, Ligne, Liste, Page } from "@/ui/base";
import { LigneDeconnexion } from "@/ui/Compte";
import { LigneNotifications } from "@/ui/Notifications";

export default function Profil() {
  const { compte } = useSession();
  return (
    <Page entete={<Identite nom={`${compte?.operateur?.prenom ?? ""} ${compte?.operateur?.nom ?? ""}`.trim()} detail="Opérateur" />}>
      <Liste>
        {[
          compte?.role !== "OPERATEUR" && <Ligne key="d" icone={LayoutGrid} titre="Espace direction" detail="Planning, réservations, clients" onPress={() => router.replace("/direction")} />,
          <LigneNotifications key="n" />, <LigneDeconnexion key="q" />,
        ]}
      </Liste>
    </Page>
  );
}
