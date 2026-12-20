import LogOut from "lucide-react-native/icons/log-out";
import { confirmer } from "@/lib/actions";
import { useSession } from "@/lib/session";
import { Ligne } from "@/ui/base";

export function LigneDeconnexion({ sansEmail = false }: { sansEmail?: boolean }) {
  const { compte, deconnecter } = useSession();
  return (
    <Ligne
      icone={LogOut}
      ton="rouge"
      titre="Se déconnecter"
      detail={sansEmail ? undefined : compte?.email}
      onPress={async () => {
        if (await confirmer("Se déconnecter ?", "Il faudra saisir à nouveau votre mot de passe.", "Se déconnecter", true)) await deconnecter();
      }}
    />
  );
}
