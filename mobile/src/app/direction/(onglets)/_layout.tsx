import { Tabs } from "expo-router/js-tabs";
import CalendarDays from "lucide-react-native/icons/calendar-days";
import ClipboardList from "lucide-react-native/icons/clipboard-list";
import House from "lucide-react-native/icons/house";
import LayoutGrid from "lucide-react-native/icons/layout-grid";
import Users from "lucide-react-native/icons/users";
import { useSession } from "@/lib/session";
import { ecouteOnglets, onglet, useOptionsOnglets } from "@/ui/onglets";

export default function Onglets() {
  const options = useOptionsOnglets();
  // Un comptable n'a que « Plus » : factures et statistiques.
  const permissions = useSession().compte?.permissions ?? [];
  const planning = permissions.includes("planning");
  return (
    <Tabs screenOptions={options} screenListeners={ecouteOnglets}>
      <Tabs.Protected guard={planning}>
        <Tabs.Screen name="index" options={onglet("Accueil", House)} />
        <Tabs.Screen name="planning" options={onglet("Planning", CalendarDays)} />
        <Tabs.Screen name="reservations" options={onglet("Réservations", ClipboardList)} />
      </Tabs.Protected>
      <Tabs.Protected guard={permissions.includes("clients")}>
        <Tabs.Screen name="clients" options={onglet("Clients", Users)} />
      </Tabs.Protected>
      <Tabs.Screen name="plus" options={onglet("Plus", LayoutGrid)} />
    </Tabs>
  );
}
