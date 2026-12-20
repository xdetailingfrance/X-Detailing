import { View } from "react-native";
import type { CarteCamionsProps } from "@/ui/CarteCamions.types";
import { Camion } from "@/ui/dessins";

/** Contrôle des écrans dans un navigateur : les camions, sans fond de carte. */
export function CarteCamions({ camions }: CarteCamionsProps) {
  if (camions.length === 0) return null;
  return <View style={{ height: 190, backgroundColor: "#E3E7EE", flexDirection: "row", alignItems: "center", justifyContent: "space-evenly" }}>{camions.map((_, i) => <Camion key={i} cap={35 + 80 * i} />)}</View>;
}
