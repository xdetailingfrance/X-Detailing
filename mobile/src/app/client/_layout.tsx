import { Stack } from "expo-router";
import { cc } from "@/lib/theme";
export default function Layout() {
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: cc.fond } }} />;
}
