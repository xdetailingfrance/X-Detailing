import Briefcase from "lucide-react-native/icons/briefcase";
import { useSession } from "@/lib/session";
import { GrandTitre, Ligne, Liste, Page } from "@/ui/base";
import { LigneDeconnexion } from "@/ui/Compte";

const ROLES: Record<string, string> = { PRO_RESPONSABLE: "Responsable", PRO_UTILISATEUR: "Collaborateur", PRO_COMPTABLE: "Comptable" };
export default function ComptePro() {
  const { compte } = useSession();
  return (
    <Page entete={<GrandTitre>Compte</GrandTitre>}>
      <Liste>{[<Ligne key="e" icone={Briefcase} titre={compte?.entreprise?.raisonSociale ?? ""} detail={[compte?.nom, ROLES[compte?.role ?? ""]].filter(Boolean).join(" · ")} />, <LigneDeconnexion key="q" />]}</Liste>
    </Page>
  );
}
