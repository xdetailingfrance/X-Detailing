import { Tabs } from "expo-router/js-tabs";
import Calendar from "lucide-react-native/icons/calendar";
import House from "lucide-react-native/icons/house";
import User from "lucide-react-native/icons/user";
import { ecouteOnglets, onglet, useOptionsOnglets } from "@/ui/onglets";

export default function Onglets() {
  const options = useOptionsOnglets();
  return (
    <Tabs screenOptions={options} screenListeners={ecouteOnglets}>
      <Tabs.Screen name="index" options={onglet("Accueil", House)} />
      <Tabs.Screen name="reservations" options={onglet("Réservations", Calendar)} />
      <Tabs.Screen name="profil" options={onglet("Profil", User)} />
    </Tabs>
  );
}
