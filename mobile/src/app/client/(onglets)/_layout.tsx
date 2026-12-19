import { Tabs } from "expo-router/js-tabs";
import Calendar from "lucide-react-native/icons/calendar";
import House from "lucide-react-native/icons/house";
import User from "lucide-react-native/icons/user";
import { cc, policeClient } from "@/lib/theme";
import { onglet, useOptionsOnglets } from "@/ui/onglets";

export default function Onglets() {
  const options = useOptionsOnglets();
  return (
    <Tabs
      screenOptions={{
        ...options,
        tabBarActiveTintColor: cc.violet,
        tabBarInactiveTintColor: cc.gris,
        tabBarLabelStyle: { ...options.tabBarLabelStyle, fontFamily: policeClient.demi, fontSize: 11.5 },
        tabBarStyle: { ...options.tabBarStyle, backgroundColor: cc.fond, borderTopColor: cc.trait },
      }}
    >
      <Tabs.Screen name="index" options={onglet("Accueil", House)} />
      <Tabs.Screen name="reservations" options={onglet("Réservations", Calendar)} />
      <Tabs.Screen name="profil" options={onglet("Profil", User)} />
    </Tabs>
  );
}
