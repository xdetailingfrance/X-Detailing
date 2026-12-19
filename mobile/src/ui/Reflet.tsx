import { useId, useState } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from "react-native-svg";

const TEINTES = [[0, "#481D94"], [0.4, "#6E31E8"], [0.52, "#A989FC"], [0.59, "#8D5EEA"], [0.69, "#6023D0"], [1, "#561EB6"]] as const;
// Penché de 25°, comme sur la vidéo.
const ANGLE = (115 * Math.PI) / 180;
const DX = Math.sin(ANGLE);
const DY = -Math.cos(ANGLE);

const propre = (id: string) => id.replace(/[^a-zA-Z0-9]/g, "");

/** Le violet brillant des boutons : un dégradé et son éclat en travers. */
export function Reflet({ rayon }: { rayon: number }) {
  const id = `r${propre(useId())}`;
  const [t, setT] = useState({ l: 0, h: 0 });
  const demi = (t.l * DX + t.h * DY) / 2;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: rayon, overflow: "hidden", backgroundColor: TEINTES[1][1] }]} onLayout={({ nativeEvent: { layout } }) => setT({ l: layout.width, h: layout.height })}>
      {t.l > 0 && (
        <Svg width={t.l} height={t.h}>
          <Defs>
            <LinearGradient id={id} gradientUnits="userSpaceOnUse" x1={t.l / 2 - DX * demi} y1={t.h / 2 - DY * demi} x2={t.l / 2 + DX * demi} y2={t.h / 2 + DY * demi}>
              {TEINTES.map(([o, teinte]) => <Stop key={o} offset={o} stopColor={teinte} />)}
            </LinearGradient>
          </Defs>
          <Rect width={t.l} height={t.h} fill={`url(#${id})`} />
        </Svg>
      )}
    </View>
  );
}

/** Halo violet sur fond de nuit. `cx` et `cy` en fraction de la surface. */
export function Halo({ cx, cy, rayon, force = 0.5 }: { cx: number; cy: number; rayon: number; force?: number }) {
  const id = `h${propre(useId())}`;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%">
        <Defs>
          <RadialGradient id={id} cx={cx} cy={cy} r={rayon}>
            <Stop offset={0} stopColor="#4C1D95" stopOpacity={force} />
            <Stop offset={1} stopColor="#4C1D95" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}
