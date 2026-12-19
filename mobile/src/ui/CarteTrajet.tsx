import House from "lucide-react-native/icons/house";
import { useEffect, useRef } from "react";
import { Platform, View } from "react-native";
import MapView, { Marker, Polyline } from "react-native-maps";
import { useGlissement } from "@/lib/glissement";
import { cc } from "@/lib/theme";
import { T } from "@/ui/base";
import type { CarteTrajetProps } from "@/ui/CarteTrajet.types";
import { Camion } from "@/ui/dessins";

/**
 * Plans d'Apple sur iPhone : sans clé. Google Maps, sur Android, en exige une
 * et ferme l'application sans elle : la carte y attend donc d'être configurée.
 */
export function CarteTrajet({ operateur, destination, trace }: CarteTrajetProps) {
  const carte = useRef<MapView>(null);
  const deplacee = useRef(false);
  const camion = useGlissement(operateur, trace);
  const points = [operateur, destination].filter((p) => p !== null);
  const cle = points.map((p) => `${p.latitude},${p.longitude}`).join("|");

  const cadrer = () => {
    // La personne a bougé la carte : on ne la lui reprend pas des mains.
    if (deplacee.current || points.length < 2) return;
    // La route entière, qui peut sortir du rectangle formé par ses deux bouts.
    const route = trace.map(([longitude, latitude]) => ({ latitude, longitude }));
    carte.current?.fitToCoordinates([...points, ...route], { edgePadding: { top: 130, right: 50, bottom: 60, left: 50 }, animated: true });
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `cle` résume les points
  useEffect(cadrer, [cle]);

  const centre = operateur ?? destination;
  if (!centre || Platform.OS === "android") {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: "#E3E7EE", padding: 24 }}>
        <T couleur={cc.gris} style={{ textAlign: "center" }}>{centre ? "La carte n'est pas encore disponible sur Android." : "La carte s'affichera dès que sa position arrivera."}</T>
      </View>
    );
  }
  return (
    <MapView
      ref={carte}
      style={{ flex: 1 }}
      mapType="mutedStandard"
      userInterfaceStyle="light"
      initialRegion={{ ...centre, latitudeDelta: 0.02, longitudeDelta: 0.02 }}
      onMapReady={cadrer}
      onPanDrag={() => {
        deplacee.current = true;
      }}
      showsPointsOfInterests={false}
      showsCompass={false}
      rotateEnabled={false}
      pitchEnabled={false}
      toolbarEnabled={false}
    >
      {camion && camion.reste.length > 1 && <Polyline coordinates={camion.reste} strokeColor="#0C0810" strokeWidth={5} lineCap="round" lineJoin="round" />}
      {destination && (
        <Marker coordinate={destination} title="Votre véhicule" anchor={{ x: 0.5, y: 0.5 }}>
          <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: cc.encre, borderWidth: 3, borderColor: "#fff", alignItems: "center", justifyContent: "center" }}><House color="#fff" size={15} /></View>
        </Marker>
      )}
      {camion && (
        <Marker coordinate={camion.point} title="Votre opérateur" anchor={{ x: 0.5, y: 0.5 }} zIndex={2}>
          <Camion cap={camion.cap} />
        </Marker>
      )}
    </MapView>
  );
}
