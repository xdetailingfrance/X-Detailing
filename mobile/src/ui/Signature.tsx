import { useRef, useState } from "react";
import { Pressable, View, type GestureResponderEvent } from "react-native";
import Svg, { Path } from "react-native-svg";
import { c } from "@/lib/theme";
import { T } from "@/ui/base";

export type Trace = { chemins: string[]; largeur: number; hauteur: number };
const HAUTEUR = 130;

/** Un point posé par erreur n'est pas une signature. */
export const signee = (t: Trace) => t.chemins.join("").split("L").length > 8;

/** Image envoyée au dossier : du dessin vectoriel, lisible par le site. */
export function imageSignature(t: Trace) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${t.largeur}" height="${t.hauteur}" viewBox="0 0 ${t.largeur} ${t.hauteur}"><rect width="100%" height="100%" fill="white"/><path d="${t.chemins.join(" ")}" fill="none" stroke="#14103a" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
export const traceVide: Trace = { chemins: [], largeur: 300, hauteur: HAUTEUR };

export function Signature({ titre, trace, onChange, onDessin }: {
  titre: string; trace: Trace; onChange: (t: Trace) => void;
  /** Vrai pendant le tracé : la page ne doit pas défiler sous le doigt. */
  onDessin: (enCours: boolean) => void;
}) {
  const [largeur, setLargeur] = useState(300);
  // Les mouvements arrivent plus vite que les rendus : le tracé en cours vit
  // ici, l'affichage suit.
  const chemins = useRef<string[]>([]);
  const point = (e: GestureResponderEvent) => {
    const { locationX: x, locationY: y } = e.nativeEvent;
    return `${Math.round(Math.min(Math.max(x, 0), largeur))} ${Math.round(Math.min(Math.max(y, 0), HAUTEUR))}`;
  };
  const poser = (suite: string[]) => {
    chemins.current = suite;
    onChange({ chemins: suite, largeur, hauteur: HAUTEUR });
  };

  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <T poids="gras" taille={17}>{titre}</T>
        <Pressable hitSlop={12} accessibilityRole="button" onPress={() => onChange(traceVide)}>
          <T poids="demi" couleur={c.violet}>Effacer</T>
        </Pressable>
      </View>
      <View
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderTerminationRequest={() => false}
        onResponderGrant={(e) => {
          onDessin(true);
          poser([...trace.chemins, `M${point(e)}`]);
        }}
        onResponderMove={(e) => {
          const dernier = chemins.current.at(-1) ?? `M${point(e)}`;
          poser([...chemins.current.slice(0, -1), `${dernier}L${point(e)}`]);
        }}
        onResponderRelease={() => onDessin(false)}
        onResponderTerminate={() => onDessin(false)}
        accessibilityLabel={`${titre} : zone à signer du doigt`}
        onLayout={(e) => setLargeur(Math.round(e.nativeEvent.layout.width))}
        style={{ height: HAUTEUR, borderRadius: 18, borderWidth: 1.5, borderStyle: "dashed", borderColor: "#CBD5E1", backgroundColor: "#fff", overflow: "hidden" }}
      >
        <View pointerEvents="none" style={{ flex: 1 }}>
          <Svg width="100%" height="100%">
            <Path d={trace.chemins.join(" ") || "M0 0"} fill="none" stroke="#14103a" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
          </Svg>
        </View>
      </View>
    </View>
  );
}
