import { useEffect, useState } from "react";
import { Animated, Easing } from "react-native";
import Svg, { Circle, Path, Rect } from "react-native-svg";
import { cc } from "@/lib/theme";
import type { Categorie } from "@/lib/types";

/** Silhouettes au trait, une par catégorie. */
const CONTOURS: Record<Categorie, string> = {
  CITADINE: "M4 22V15L10 8H30L40 17H45V22",
  BERLINE: "M2 22V17L12 8H30L40 16L48 17V22",
  SUV: "M3 22V9L8 5H33L41 12H47V22",
  MONOSPACE: "M3 22V8L7 5H30L43 14H47V22",
  UTILITAIRE: "M2 22V4H33L42 13H48V22",
};
export function Silhouette({ categorie, couleur }: { categorie: Categorie; couleur: string }) {
  return (
    <Svg width={50} height={30} viewBox="0 0 50 30">
      <Path d={CONTOURS[categorie]} stroke={couleur} strokeWidth={1.7} fill="none" />
      <Circle cx={13} cy={24} r={4.6} stroke={couleur} strokeWidth={1.7} fill="none" />
      <Circle cx={37} cy={24} r={4.6} stroke={couleur} strokeWidth={1.7} fill="none" />
    </Svg>
  );
}

export const CAMION = { largeur: 34, longueur: 56 };
/** Le camion vu du dessus, avant vers le haut : `cap` le tourne, 0 = nord. */
export function Camion({ cap }: { cap: number }) {
  return (
    <Svg width={CAMION.longueur} height={CAMION.longueur} viewBox="-28 -28 56 56">
      <Rect x={-14} y={-27} width={28} height={54} rx={7} fill="#fff" stroke="#C9CBD6" strokeWidth={1} transform={`rotate(${cap})`} />
      <Path d="M-16 -13H16" stroke="#15101F" strokeWidth={5} strokeLinecap="round" transform={`rotate(${cap})`} />
      <Path d="M-13 -19H13V-6H-13Z" fill="#fff" transform={`rotate(${cap})`} />
      <Path d="M-9 -17H9L10 -9H-10Z" fill="#15101F" transform={`rotate(${cap})`} />
      <Path d="M-9 -25H-6M6 -25H9" stroke="#F6D67A" strokeWidth={3} strokeLinecap="round" transform={`rotate(${cap})`} />
      <Path d="M-9 25.5H-6M6 25.5H9" stroke="#D64545" strokeWidth={2.4} strokeLinecap="round" transform={`rotate(${cap})`} />
      <Path d="M-8 -2L8 20" stroke="#4C1D95" strokeWidth={4.4} strokeLinecap="round" transform={`rotate(${cap})`} />
      <Path d="M8 -2L-8 20" stroke={cc.violetVif} strokeWidth={4.4} strokeLinecap="round" transform={`rotate(${cap})`} />
    </Svg>
  );
}

/** Anneau de progression, de 0 à 1. */
export function Anneau({ part, taille, trait, fond, couleur }: { part: number; taille: number; trait: number; fond: string; couleur: string }) {
  const r = (taille - trait) / 2;
  const tour = 2 * Math.PI * r;
  return (
    <Svg width={taille} height={taille}>
      <Circle cx={taille / 2} cy={taille / 2} r={r} stroke={fond} strokeWidth={trait} fill="none" />
      <Circle cx={taille / 2} cy={taille / 2} r={r} stroke={couleur} strokeWidth={trait} fill="none" strokeLinecap="round" strokeDasharray={[tour * Math.max(0.005, part), tour]} transform={`rotate(-90 ${taille / 2} ${taille / 2})`} />
    </Svg>
  );
}

/** L'attente : le même anneau, qui tourne. */
export function Attente({ taille = 34, trait = 3.5 }: { taille?: number; trait?: number }) {
  const [angle] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const tour = Animated.loop(Animated.timing(angle, { toValue: 1, duration: 1000, easing: Easing.linear, useNativeDriver: true }));
    tour.start();
    return () => tour.stop();
  }, [angle]);
  return (
    <Animated.View accessibilityLabel="En attente" style={{ width: taille, height: taille, transform: [{ rotate: angle.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] }) }] }}>
      <Anneau part={0.28} taille={taille} trait={trait} fond="#E7E0F8" couleur={cc.violet} />
    </Animated.View>
  );
}
