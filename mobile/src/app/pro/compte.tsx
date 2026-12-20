import { useSession } from "@/lib/session";
import { Identite, Liste, Page } from "@/ui/base";
import { LigneDeconnexion } from "@/ui/Compte";
import { LigneNotifications } from "@/ui/Notifications";

const ROLES: Record<string, string> = { PRO_RESPONSABLE: "Responsable", PRO_UTILISATEUR: "Collaborateur", PRO_COMPTABLE: "Comptable" };
export default function ComptePro() {
  const { compte } = useSession();
  return (
    <Page entete={<Identite nom={compte?.entreprise?.raisonSociale ?? "Compte"} detail={[compte?.nom, ROLES[compte?.role ?? ""]].filter(Boolean).join(" · ")} />}>
      <Liste>{[<LigneNotifications key="n" />, <LigneDeconnexion key="q" />]}</Liste>
    </Page>
  );
}
