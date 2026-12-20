import { Tabs } from "expo-router/js-tabs";
import CalendarDays from "lucide-react-native/icons/calendar-days";
import FileText from "lucide-react-native/icons/file-text";
import List from "lucide-react-native/icons/list";
import User from "lucide-react-native/icons/user";
import { useSession } from "@/lib/session";
import { ecouteOnglets, onglet, useOptionsOnglets } from "@/ui/onglets";

export default function Onglets() {
  const options = useOptionsOnglets();
  const permissions = useSession().compte?.permissions ?? [];
  return (
    <Tabs screenOptions={options} screenListeners={ecouteOnglets}>
      <Tabs.Screen name="index" options={onglet(permissions.includes("factures") ? "Relevé" : "Passages", List)} />
      <Tabs.Protected guard={permissions.includes("reserver")}>
        <Tabs.Screen name="reserver" options={onglet("Réserver", CalendarDays)} />
      </Tabs.Protected>
      <Tabs.Protected guard={permissions.includes("factures")}>
        <Tabs.Screen name="factures" options={onglet("Factures", FileText)} />
      </Tabs.Protected>
      <Tabs.Screen name="compte" options={onglet("Compte", User)} />
    </Tabs>
  );
}
