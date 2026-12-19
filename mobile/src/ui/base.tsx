import ChevronLeft from "lucide-react-native/icons/chevron-left";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import type { LucideIcon } from "lucide-react-native";
import { router } from "expo-router";
import { useContext, useState, type ReactNode } from "react";
import {
  ActivityIndicator, Image, KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView, StyleSheet,
  Text, TextInput, View, type StyleProp, type TextInputProps, type TextProps, type TextStyle, type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { c as ce, cc, HabillageClient, police as policeEquipe, policeClient } from "@/lib/theme";
import { Reflet } from "@/ui/Reflet";

export type Icone = LucideIcon;

function useHabillage() {
  const client = useContext(HabillageClient);
  return { client, c: client ? cc : ce, police: client ? policeClient : policeEquipe };
}

type Poids = keyof typeof policeEquipe;
export function T({ taille = 15, poids = "normal", couleur, style, ...reste }: TextProps & { taille?: number; poids?: Poids; couleur?: string }) {
  const { c, police } = useHabillage();
  return (
    <Text
      maxFontSizeMultiplier={1.4}
      {...reste}
      style={[{ fontFamily: police[poids], fontSize: taille, lineHeight: Math.round(taille * 1.35), color: couleur ?? c.encre }, style]}
    />
  );
}

/** Page défilante, avec son pied fixe et le tirer-pour-actualiser. */
export function Page({ children, entete, pied, rafraichir, enCours = false, defile = true }: {
  children: ReactNode; entete?: ReactNode; pied?: ReactNode; rafraichir?: () => void; enCours?: boolean; defile?: boolean;
}) {
  const { c } = useHabillage();
  const marges = useSafeAreaInsets();
  const [tire, setTire] = useState(false);
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.fond }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView
        scrollEnabled={defile}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingTop: marges.top + 12, paddingBottom: pied ? 24 : marges.bottom + 24, paddingHorizontal: 20, gap: 14 }}
        refreshControl={
          rafraichir ? (
            <RefreshControl
              refreshing={tire && enCours}
              tintColor={c.violet}
              colors={[c.violet]}
              onRefresh={() => {
                setTire(true);
                rafraichir();
              }}
            />
          ) : undefined
        }
      >
        {entete}
        {children}
      </ScrollView>
      {pied && <View style={[s.pied, { paddingBottom: Math.max(marges.bottom, 16) }]}>{pied}</View>}
    </KeyboardAvoidingView>
  );
}

export function retour() {
  if (router.canGoBack()) router.back();
  else router.replace("/");
}

export function Barre({ titre, droite, retour: versRetour = retour, discret = false }: { titre: string; droite?: ReactNode; retour?: () => void; discret?: boolean }) {
  const { c, client } = useHabillage();
  return (
    <View style={s.barre}>
      <Pressable onPress={versRetour} hitSlop={12} accessibilityRole="button" accessibilityLabel="Retour" style={[s.rond, client && s.rondClient]}>
        <ChevronLeft color={c.encre} size={client ? 20 : 24} />
      </Pressable>
      <T poids={discret ? "demi" : "gras"} taille={discret ? 14.5 : 17} couleur={discret ? "#4E4A58" : undefined} style={{ flex: 1, textAlign: "center" }} numberOfLines={1} accessibilityRole="header">
        {titre}
      </T>
      <View style={[s.rond, { alignItems: "flex-end" }]}>{droite}</View>
    </View>
  );
}

export function EnTete({ surtitre, titre, droite }: { surtitre: string; titre: string; droite?: ReactNode }) {
  const { c } = useHabillage();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
      <Image source={require("../../assets/logo.png")} style={{ width: 54, height: 44 }} resizeMode="contain" accessibilityLabel="X Detailing" />
      <View style={{ flex: 1 }}>
        <T couleur={c.gris} taille={14}>{surtitre}</T>
        <T poids="tresGras" taille={22} numberOfLines={1} accessibilityRole="header">{titre}</T>
      </View>
      {droite}
    </View>
  );
}

export function GrandTitre({ children, droite }: { children: string; droite?: ReactNode }) {
  return (
    <View style={s.rangee}>
      <T poids="tresGras" taille={32} accessibilityRole="header">{children}</T>
      {droite}
    </View>
  );
}
export function Titre({ children, droite }: { children: string; droite?: ReactNode }) {
  return (
    <View style={[s.rangee, { marginTop: 6 }]}>
      <T poids="gras" taille={19} style={{ flexShrink: 1 }} accessibilityRole="header">{children}</T>
      {droite}
    </View>
  );
}
export const Rubrique = ({ children }: { children: string }) => (
  <T poids="demi" taille={12.5} couleur={ce.gris} style={{ letterSpacing: 0.9, marginTop: 6, marginLeft: 6, marginBottom: -4 }} accessibilityRole="header">
    {children.toUpperCase()}
  </T>
);

export function Carte({ children, style, onPress, label }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; label?: string }) {
  const { client } = useHabillage();
  const base = [s.carte, client && s.carteClient];
  if (!onPress) return <View style={[base, style]}>{children}</View>;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => [base, style, pressed && { opacity: 0.75 }]}>
      {children}
    </Pressable>
  );
}

/** Carte sans marge : des lignes séparées d'un filet. */
export function Liste({ children }: { children: ReactNode[] }) {
  const { c, client } = useHabillage();
  const lignes = children.filter(Boolean);
  return (
    <View style={[s.carte, client && s.carteClient, client && { backgroundColor: c.fond }, { padding: 0, overflow: "hidden" }]}>
      {lignes.map((ligne, i) => (
        <View key={i} style={i > 0 && { borderTopWidth: StyleSheet.hairlineWidth * 2, borderColor: c.trait }}>
          {ligne}
        </View>
      ))}
    </View>
  );
}

type Ton = "violet" | "vert" | "jaune" | "rouge" | "gris" | "orange";
export const TONS: Record<Ton, { fond: string; texte: string }> = {
  violet: { fond: ce.violetPale, texte: ce.violet },
  vert: { fond: ce.vertPale, texte: ce.vert },
  jaune: { fond: ce.jaunePale, texte: ce.jaune },
  rouge: { fond: ce.rougePale, texte: ce.rouge },
  gris: { fond: ce.bleuGris, texte: "#475569" },
  orange: { fond: ce.orangePale, texte: "#B4480B" },
};
export function Pastille({ children, ton = "violet" }: { children: string; ton?: Ton }) {
  return (
    <View style={{ backgroundColor: TONS[ton].fond, borderRadius: 8, paddingHorizontal: 9, paddingVertical: 4, alignSelf: "flex-start" }}>
      <T poids="demi" taille={12.5} couleur={TONS[ton].texte} numberOfLines={1}>{children}</T>
    </View>
  );
}

export function Tuile({ icone: Ic, ton = "violet" }: { icone: Icone; ton?: Ton }) {
  return (
    <View style={{ width: 42, height: 42, borderRadius: 12, backgroundColor: TONS[ton].fond, alignItems: "center", justifyContent: "center" }}>
      <Ic color={TONS[ton].texte} size={20} />
    </View>
  );
}

export function Ligne({ icone, ton, titre, detail, onPress, droite }: {
  icone?: Icone; ton?: Ton; titre: string; detail?: string | null; onPress?: () => void; droite?: ReactNode;
}) {
  const { c } = useHabillage();
  return (
    <Pressable
      disabled={!onPress}
      onPress={onPress}
      accessibilityRole={onPress ? "button" : undefined}
      style={({ pressed }) => [{ flexDirection: "row", alignItems: "center", gap: 14, padding: 16 }, pressed && { backgroundColor: c.fond }]}
    >
      {icone && <Tuile icone={icone} ton={ton} />}
      <View style={{ flex: 1 }}>
        <T poids="demi" taille={15.5}>{titre}</T>
        {!!detail && <T taille={13.5} couleur={c.gris}>{detail}</T>}
      </View>
      {droite ?? (onPress && <ChevronRight color={c.grisClair} size={18} />)}
    </Pressable>
  );
}

export function Info({ nom, valeur }: { nom: string; valeur: string }) {
  const { c } = useHabillage();
  return (
    <View style={[s.rangee, { gap: 16 }]}>
      <T couleur={c.gris}>{nom}</T>
      <T poids="demi" style={{ flexShrink: 1, textAlign: "right" }}>{valeur}</T>
    </View>
  );
}

export function Chiffre({ icone, ton, titre, valeur, detail, tonDetail, onPress }: {
  icone: Icone; ton?: Ton; titre: string; valeur: string; detail?: string; tonDetail?: Ton; onPress?: () => void;
}) {
  const { c } = useHabillage();
  return (
    <Carte style={{ flex: 1, gap: 3 }} onPress={onPress} label={`${titre} : ${valeur}`}>
      <View style={{ marginBottom: 8 }}><Tuile icone={icone} ton={ton} /></View>
      <T couleur={c.gris} taille={14}>{titre}</T>
      <T poids="tresGras" taille={23} numberOfLines={1} adjustsFontSizeToFit>{valeur}</T>
      {!!detail && <T taille={12.5} poids={tonDetail ? "demi" : "normal"} couleur={tonDetail ? TONS[tonDetail].texte : c.gris}>{detail}</T>}
    </Carte>
  );
}

export function Bouton({ children, onPress, icone: Ic, genre = "plein", enCours = false, inactif = false, style }: {
  children: string; onPress: () => void; icone?: Icone; genre?: "plein" | "pale" | "contour" | "blanc" | "danger"; enCours?: boolean; inactif?: boolean; style?: StyleProp<ViewStyle>;
}) {
  const { c, client } = useHabillage();
  const g = {
    plein: { fond: c.violet, texte: "#fff", bord: c.violet },
    pale: { fond: c.violetPale, texte: c.violet, bord: c.violetPale },
    contour: { fond: "#fff", texte: c.encre, bord: "#CBD5E1" },
    blanc: { fond: "#fff", texte: "#000", bord: "#fff" },
    danger: { fond: "#fff", texte: c.rouge, bord: "#F3C2C2" },
  }[genre];
  const bloque = inactif || enCours;
  const reflet = client && genre === "plein" && !inactif;
  if (client && genre === "plein" && inactif) Object.assign(g, { fond: "#D3CEE0", bord: "#D3CEE0" });
  return (
    <Pressable
      onPress={onPress}
      disabled={bloque}
      accessibilityRole="button"
      accessibilityState={{ disabled: bloque, busy: enCours }}
      style={({ pressed }) => [s.bouton, { backgroundColor: g.fond, borderColor: g.bord, opacity: inactif && !(client && genre === "plein") ? 0.45 : pressed ? 0.8 : 1 }, client && s.boutonClient, reflet && s.lueur, style]}
    >
      {reflet && <Reflet rayon={15} />}
      {enCours ? <ActivityIndicator color={g.texte} /> : (
        <>
          {Ic && <View><Ic color={g.texte} size={19} /></View>}
          <T poids="demi" taille={16} couleur={g.texte} style={{ textAlign: "center", flexShrink: 1 }}>{children}</T>
        </>
      )}
    </Pressable>
  );
}

export function BoutonIcone({ icone: Ic, onPress, label }: { icone: Icone; onPress: () => void; label: string }) {
  const { c } = useHabillage();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => [s.icone, pressed && { opacity: 0.6 }]}>
      <Ic color={c.violet} size={21} />
    </Pressable>
  );
}

export function Champ({ nom, style, ...reste }: TextInputProps & { nom?: string }) {
  const { c, client } = useHabillage();
  return (
    <View style={{ gap: 6 }}>
      {nom && <T poids={client ? "moyen" : "demi"} taille={14}>{nom}</T>}
      <TextInput
        accessibilityLabel={nom ?? reste.placeholder}
        placeholderTextColor={c.grisClair}
        maxFontSizeMultiplier={1.4}
        {...reste}
        style={[s.champ, client && { backgroundColor: c.carte, borderColor: c.trait, fontFamily: policeClient.normal }, reste.multiline && { minHeight: 84, textAlignVertical: "top" }, style as StyleProp<TextStyle>]}
      />
    </View>
  );
}

export function Choix<V extends string>({ options, valeur, onChange }: { options: { valeur: V; libelle: string }[]; valeur: V; onChange: (v: V) => void }) {
  const { c } = useHabillage();
  return (
    <View style={s.segments} accessibilityRole="tablist">
      {options.map((o) => {
        const actif = o.valeur === valeur;
        return (
          <Pressable key={o.valeur} onPress={() => onChange(o.valeur)} accessibilityRole="tab" accessibilityState={{ selected: actif }} style={[s.segment, actif && s.segmentActif]}>
            <T poids="demi" taille={13.5} couleur={actif ? c.encre : c.gris} numberOfLines={1}>{o.libelle}</T>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Puce({ children, actif, onPress, ton = "violet" }: { children: string; actif: boolean; onPress: () => void; ton?: "violet" | "nuit" }) {
  const { c, client } = useHabillage();
  const nuit = ton === "nuit" && actif;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: actif }}
      style={[s.puce, client && { minHeight: 40, backgroundColor: c.fond, borderColor: c.trait }, actif && { borderColor: nuit ? c.encre : c.violet, backgroundColor: nuit ? c.encre : c.violetPale }]}
    >
      <T poids="demi" taille={14} couleur={nuit ? "#fff" : actif ? c.violet : "#334155"}>{children}</T>
    </Pressable>
  );
}
export const Puces = ({ children }: { children: ReactNode }) => <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 9 }}>{children}</View>;

export function Encart({ children, ton = "violet" }: { children: ReactNode; ton?: Ton }) {
  const { c } = useHabillage();
  return (
    <View style={{ backgroundColor: TONS[ton].fond, borderRadius: 14, padding: 14 }}>
      {typeof children === "string" ? <T taille={14.5} couleur={ton === "violet" ? c.encre : TONS[ton].texte}>{children}</T> : children}
    </View>
  );
}
export const Vide = ({ children }: { children: string }) => (
  <Carte><T couleur={ce.gris} style={{ textAlign: "center", paddingVertical: 10 }}>{children}</T></Carte>
);

/** Attente ou panne, à la place du contenu ; l'erreur seule s'il y en a déjà. */
export function Etat({ erreur, vide, reessayer }: { erreur: string | null; vide: boolean; reessayer: () => void }) {
  const { c } = useHabillage();
  if (erreur)
    return (
      <Carte style={{ gap: 12 }}>
        <T couleur={c.rouge}>{erreur}</T>
        <Bouton genre="pale" onPress={reessayer}>Réessayer</Bouton>
      </Carte>
    );
  return vide ? <ActivityIndicator color={c.violet} style={{ marginTop: 48 }} /> : null;
}

const s = StyleSheet.create({
  pied: { backgroundColor: "#fff", paddingHorizontal: 20, paddingTop: 14, gap: 10, borderTopWidth: 1, borderColor: ce.trait },
  barre: { flexDirection: "row", alignItems: "center", minHeight: 44 },
  rond: { width: 44, height: 44, justifyContent: "center" },
  rangee: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  carte: { backgroundColor: ce.carte, borderRadius: 20, padding: 16, shadowColor: "#0F172A", shadowOpacity: 0.04, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 1 },
  carteClient: { backgroundColor: cc.carte, borderWidth: 1, borderColor: cc.trait, borderRadius: 18, shadowOpacity: 0, elevation: 0 },
  rondClient: { width: 43, height: 43, borderRadius: 22, backgroundColor: cc.carte, borderWidth: 1, borderColor: cc.trait, alignItems: "center" },
  boutonClient: { minHeight: 56, borderRadius: 15 },
  lueur: { borderWidth: 0, shadowColor: cc.violetVif, shadowOpacity: 0.35, shadowRadius: 14, shadowOffset: { width: 0, height: 8 }, elevation: 6 },
  bouton: { minHeight: 54, borderRadius: 16, borderWidth: 1, flexDirection: "row", gap: 10, alignItems: "center", justifyContent: "center", paddingHorizontal: 16, paddingVertical: 10 },
  icone: { width: 44, height: 44, borderRadius: 14, backgroundColor: ce.violetPale, alignItems: "center", justifyContent: "center" },
  champ: { backgroundColor: "#fff", borderWidth: 1, borderColor: "#CBD5E1", borderRadius: 14, paddingHorizontal: 14, paddingVertical: 13, fontFamily: policeEquipe.normal, fontSize: 16, color: ce.encre },
  segments: { flexDirection: "row", backgroundColor: "#DFE5EC", borderRadius: 15, padding: 4 },
  segment: { flex: 1, minHeight: 40, borderRadius: 12, alignItems: "center", justifyContent: "center", paddingHorizontal: 4 },
  segmentActif: { backgroundColor: "#fff" },
  puce: { minHeight: 42, borderRadius: 21, borderWidth: 1, borderColor: "#D5DCE5", backgroundColor: "#fff", paddingHorizontal: 15, justifyContent: "center" },
});
