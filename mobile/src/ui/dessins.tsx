import { useEffect, useState } from "react";
import { Animated, Easing } from "react-native";
import Svg, { Circle, Path, Rect } from "react-native-svg";
import { c } from "@/lib/theme";
import type { Categorie } from "@/lib/types";

/** Silhouettes pleines, vitres ajourées, une par catégorie. */
const CONTOURS: Record<Categorie, string> = {
  CITADINE: "M8 23C6 23 5.5 22 5.5 20V15.5C5.5 13 6.5 11.5 8 10L12.5 5.5C13.7 4.4 15 4 17 4H30C33 4 35 4.8 37.5 7L43 12L53 13.8C56.5 14.4 58 16 58 19V21C58 22.4 57.4 23 56 23ZM13 12L16 7.8C16.5 7.2 17 7 18 7H24V12ZM26.5 7H30C32 7 33.4 7.6 35 9L38.5 12H26.5Z",
  BERLINE: "M5 23C3.6 23 3 22.3 3 21V16.5C3 14.5 4 13.4 6 13L14 11.5L20.5 6.4C22 5.3 23.5 5 25.5 5H34C37 5 39 5.7 41.5 7.7L46.5 11.8L56.5 13.5C60 14.1 61 15.6 61 18.5V21C61 22.4 60.4 23 59 23ZM19 12L23 8.5C23.7 8 24.3 7.8 25.3 7.8H30V12ZM32.5 7.8H34C36.2 7.8 37.6 8.3 39.3 9.7L42 12H32.5Z",
  SUV: "M6 23C4.6 23 4 22.3 4 21V13C4 11.5 4.3 10.6 5 9.5L8 4.3C8.8 3 9.8 2.5 11.5 2.5H34C36.5 2.5 38 3 39.8 4.8L46 10.5L56 12C59.3 12.5 60.5 14 60.5 17V21C60.5 22.4 60 23 58.5 23ZM9 10.5L11 6.3C11.3 5.7 11.8 5.5 12.5 5.5H21.5V10.5ZM24 5.5H33.5C35.3 5.5 36.4 5.9 37.6 7.1L41 10.5H24Z",
  MONOSPACE: "M6 23C4.6 23 4 22.3 4 21V11C4 8.5 4.5 7 5.8 5C7 3.1 8.5 2.5 11 2.5H31C35 2.5 38 3.4 41.5 6L50 12.5L57 14.3C59.6 15 60.5 16.6 60.5 19V21C60.5 22.4 60 23 58.5 23ZM8 10.8C8 8.5 8.3 7.5 9 6.5C9.5 5.7 10.2 5.5 11.3 5.5H20V10.8ZM22.5 5.5H31C34.3 5.5 36.7 6.2 39.5 8.3L42.8 10.8H22.5Z",
  UTILITAIRE: "M5 23C3.6 23 3 22.3 3 21V4C3 2 4 1 6 1H38C41.5 1 43.5 2 45.5 4.6L50.5 11L57 13C60 14 61 15.4 61 18V21C61 22.4 60.4 23 59 23ZM36 4.5H38.3C40.4 4.5 41.6 5.1 42.9 6.8L46 11H36Z",
};
export function Silhouette({ categorie, couleur, fond }: { categorie: Categorie; couleur: string; fond: string }) {
  return (
    <Svg width={72} height={33} viewBox="0 0 64 29">
      <Path d={CONTOURS[categorie]} fill={couleur} fillRule="evenodd" />
      {[16, 48].map((x) => <Circle key={x} cx={x} cy={22.5} r={5} fill={couleur} stroke={fond} strokeWidth={2} />)}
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
      <Path d="M8 -2L-8 20" stroke={c.accent} strokeWidth={4.4} strokeLinecap="round" transform={`rotate(${cap})`} />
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
      <Anneau part={0.28} taille={taille} trait={trait} fond={c.surfaceForte} couleur={c.encre} />
    </Animated.View>
  );
}
