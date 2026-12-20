import { Tabs } from "expo-router/js-tabs";
import CalendarDays from "lucide-react-native/icons/calendar-days";
import House from "lucide-react-native/icons/house";
import User from "lucide-react-native/icons/user";
import { ecouteOnglets, onglet, useOptionsOnglets } from "@/ui/onglets";

export default function Onglets() {
  const options = useOptionsOnglets();
  return (
    <Tabs screenOptions={options} screenListeners={ecouteOnglets}>
      <Tabs.Screen name="index" options={onglet("Aujourd'hui", House)} />
      <Tabs.Screen name="semaine" options={onglet("Planning", CalendarDays)} />
      <Tabs.Screen name="profil" options={onglet("Profil", User)} />
    </Tabs>
  );
}
