import { Platform, View } from "react-native";
import MapView, { Marker } from "react-native-maps";
import type { CarteCamionsProps } from "@/ui/CarteCamions.types";
import { Camion } from "@/ui/dessins";

/** Cadre de l'agglomération, élargi si un camion en sort. */
function region(camions: CarteCamionsProps["camions"]) {
  const lats = camions.map((p) => p.latitude);
  const lons = camions.map((p) => p.longitude);
  const [bas, haut, gauche, droite] = [Math.min(...lats), Math.max(...lats), Math.min(...lons), Math.max(...lons)];
  return { latitude: (bas + haut) / 2, longitude: (gauche + droite) / 2, latitudeDelta: Math.max(0.12, (haut - bas) * 1.8), longitudeDelta: Math.max(0.12, (droite - gauche) * 1.6) };
}

/** Une image, pas un outil : la carte ne prend pas le défilement de l'accueil. */
export function CarteCamions({ camions }: CarteCamionsProps) {
  // Sur Android, Google Maps exige une clé et ferme l'application sans elle.
  if (Platform.OS === "android" || camions.length === 0) return null;
  return (
    <View pointerEvents="none" style={{ height: 190 }}>
      <MapView key={camions.map((p) => `${p.latitude},${p.longitude}`).join("|")} style={{ flex: 1 }} mapType="mutedStandard" userInterfaceStyle="light" initialRegion={region(camions)} showsPointsOfInterests={false} showsCompass={false} scrollEnabled={false} zoomEnabled={false} rotateEnabled={false} pitchEnabled={false}>
        {camions.map((p, i) => <Marker key={i} coordinate={p} anchor={{ x: 0.5, y: 0.5 }}><Camion cap={35 + 80 * i} /></Marker>)}
      </MapView>
    </View>
  );
}
