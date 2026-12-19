import { useState } from "react";
import { View } from "react-native";
import Svg, { Polyline } from "react-native-svg";
import { useGlissement } from "@/lib/glissement";
import type { CarteTrajetProps } from "@/ui/CarteTrajet.types";
import type { Point } from "@/lib/types";
import { CAMION, Camion } from "@/ui/dessins";

/** Contrôle des écrans dans un navigateur : la route et le camion, sans fond de carte. */
export function CarteTrajet({ operateur, destination, trace }: CarteTrajetProps) {
  const [t, setT] = useState({ l: 0, h: 0 });
  const camion = useGlissement(operateur, trace);
  const points: Point[] = [...trace.map(([longitude, latitude]) => ({ latitude, longitude })), ...[operateur, destination].filter((p) => p !== null)];
  const lats = points.map((p) => p.latitude);
  const lons = points.map((p) => p.longitude);
  const ratio = Math.cos(((lats[0] ?? 0) * Math.PI) / 180);
  const echelle = Math.min((t.l - 100) / ((Math.max(...lons) - Math.min(...lons)) * ratio || 1), (t.h - 190) / (Math.max(...lats) - Math.min(...lats) || 1));
  const place = (p: Point) => ({
    x: t.l / 2 + (p.longitude - (Math.max(...lons) + Math.min(...lons)) / 2) * ratio * echelle,
    y: t.h / 2 + 35 - (p.latitude - (Math.max(...lats) + Math.min(...lats)) / 2) * echelle,
  });
  const ici = camion && place(camion.point);
  return (
    <View style={{ flex: 1, backgroundColor: "#E3E7EE" }} onLayout={({ nativeEvent: { layout } }) => setT({ l: layout.width, h: layout.height })}>
      {camion && ici && t.l > 0 && (
        <>
          <Svg width={t.l} height={t.h}><Polyline points={camion.reste.map((p) => Object.values(place(p)).join(",")).join(" ")} stroke="#0C0810" strokeWidth={5} fill="none" strokeLinejoin="round" strokeLinecap="round" /></Svg>
          <View style={{ position: "absolute", left: ici.x - CAMION.longueur / 2, top: ici.y - CAMION.longueur / 2 }}><Camion cap={camion.cap} /></View>
        </>
      )}
    </View>
  );
}
