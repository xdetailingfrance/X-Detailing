import { Stack } from "expo-router";
import { c } from "@/lib/theme";
export default function Layout() {
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.fond } }} />;
}
