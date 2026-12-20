import { Stack } from "expo-router";
import { c } from "@/lib/theme";
import { Violet } from "@/ui/teinte";
export default function Layout() {
  return <Violet><Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.fond } }} /></Violet>;
}
