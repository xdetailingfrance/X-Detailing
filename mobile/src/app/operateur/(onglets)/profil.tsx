import { router } from "expo-router";
import BadgeCheck from "lucide-react-native/icons/badge-check";
import LayoutGrid from "lucide-react-native/icons/layout-grid";
import { useSession } from "@/lib/session";
import { Identite, Ligne, Liste, Page } from "@/ui/base";
import { LigneDeconnexion } from "@/ui/Compte";
import { LigneNotifications } from "@/ui/Notifications";

export default function Profil() {
  const { compte } = useSession();
  return (
    <Page entete={<Identite nom={`${compte?.operateur?.prenom ?? ""} ${compte?.operateur?.nom ?? ""}`.trim()} detail={compte?.operateur?.licencie ? "Licencié X Detailing" : "Opérateur"} />}>
      <Liste>
        {[
          compte?.operateur?.licencie && <Ligne key="l" icone={BadgeCheck} titre="Ma licence" detail="Paiements, secteur, factures" onPress={() => router.push("/operateur/licence")} />,
          compte?.role !== "OPERATEUR" && <Ligne key="d" icone={LayoutGrid} titre="Espace direction" detail="Planning, réservations, clients" onPress={() => router.replace("/direction")} />,
          <LigneNotifications key="n" />, <LigneDeconnexion key="q" />,
        ]}
      </Liste>
    </Page>
  );
}
