import type { ReactNode } from "react";
import { Pressable, Switch, View } from "react-native";
import Plus from "lucide-react-native/icons/plus";
import { c } from "@/lib/theme";
import { BoutonIcone, T } from "@/ui/base";
import { vibrer } from "@/lib/vibrer";

/** « 12,5 » comme « 12.5 » ; vide ou illisible : null. */
export function nombre(texte: string): number | null {
  const t = texte.trim().replace(/\s/g, "").replace(",", ".");
  return t !== "" && Number.isFinite(Number(t)) ? Number(t) : null;
}

/** Un groupe de champs sous son titre. */
export const Bloc = ({ titre, detail, children }: { titre: string; detail?: string; children: ReactNode }) => (
  <View style={{ gap: 14, marginTop: 12 }}>
    <View style={{ gap: 2 }}>
      <T poids="gras" taille={20} accessibilityRole="header">{titre}</T>
      {!!detail && <T taille={14} couleur={c.gris}>{detail}</T>}
    </View>
    {children}
  </View>
);

export function Bascule({ titre, detail, valeur, onChange }: { titre: string; detail?: string; valeur: boolean; onChange: (v: boolean) => void }) {
  return (
    <Pressable onPress={() => { vibrer.choix(); onChange(!valeur); }} accessibilityRole="switch" accessibilityState={{ checked: valeur }} accessibilityLabel={titre} style={{ flexDirection: "row", alignItems: "center", gap: 14, minHeight: 48 }}>
      <View style={{ flex: 1 }}>
        <T poids="moyen">{titre}</T>
        {!!detail && <T taille={14} couleur={c.gris}>{detail}</T>}
      </View>
      <View pointerEvents="none"><Switch value={valeur} trackColor={{ true: c.encre, false: c.inactif }} /></View>
    </Pressable>
  );
}

/** Le « + » en haut à droite d'une liste. */
export const Ajouter = ({ label, onPress }: { label: string; onPress: () => void }) => <BoutonIcone icone={Plus} label={label} onPress={onPress} />;
