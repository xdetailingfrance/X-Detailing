import ArrowLeft from "lucide-react-native/icons/arrow-left";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import type { LucideIcon } from "lucide-react-native";
import Eye from "lucide-react-native/icons/eye";
import EyeOff from "lucide-react-native/icons/eye-off";
import { router, useScrollToTop } from "expo-router";
import { useEffect, useRef, useState, type ComponentRef, type ReactNode, type Ref } from "react";
import {
  ActivityIndicator, Animated, Image, Keyboard, KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView, StyleSheet,
  Text, TextInput, View, type PressableProps, type StyleProp, type TextInputProps, type TextProps, type TextStyle, type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { initiales } from "@/lib/format";
import { c, graisse, rayon } from "@/lib/theme";
import { vibrer } from "@/lib/vibrer";
import { useTeinte } from "@/ui/teinte";

export type Icone = LucideIcon;

type Poids = keyof typeof graisse;
/** Les interlignes se resserrent sur les titres, comme chez Apple. */
export function T({ taille = 16, poids = "normal", couleur = c.encre, style, ...reste }: TextProps & { taille?: number; poids?: Poids; couleur?: string }) {
  return (
    <Text
      maxFontSizeMultiplier={1.4}
      {...reste}
      style={[{ fontWeight: graisse[poids], fontSize: taille, lineHeight: Math.round(taille * (taille >= 20 ? 1.2 : 1.4)), letterSpacing: taille >= 28 ? -0.6 : taille >= 20 ? -0.3 : 0, color: couleur }, style]}
    />
  );
}

const PressableAnime = Animated.createAnimatedComponent(Pressable);
/** Surface qui s'enfonce sous le doigt. `fondPresse` l'assombrit en plus. */
export function Touche({ style, fondPresse, vibre = false, onPress, children, ...reste }: Omit<PressableProps, "style" | "children"> & {
  style?: StyleProp<ViewStyle>; fondPresse?: string; vibre?: boolean; children?: ReactNode;
}) {
  const [echelle] = useState(() => new Animated.Value(1));
  const [presse, setPresse] = useState(false);
  const vers = (toValue: number) => Animated.spring(echelle, { toValue, useNativeDriver: Platform.OS !== "web", speed: 40, bounciness: 0 }).start();
  return (
    <PressableAnime
      accessibilityRole="button"
      {...reste}
      onPressIn={() => {
        setPresse(true);
        vers(0.97);
      }}
      onPressOut={() => {
        setPresse(false);
        vers(1);
      }}
      onPress={(e) => {
        if (vibre) vibrer.appui();
        onPress?.(e);
      }}
      style={[style, presse && !!fondPresse && { backgroundColor: fondPresse }, { transform: [{ scale: echelle }] }]}
    >
      {children}
    </PressableAnime>
  );
}

function useClavier() {
  const [ouvert, setOuvert] = useState(false);
  useEffect(() => {
    const ios = Platform.OS === "ios";
    const a = Keyboard.addListener(ios ? "keyboardWillShow" : "keyboardDidShow", () => setOuvert(true));
    const b = Keyboard.addListener(ios ? "keyboardWillHide" : "keyboardDidHide", () => setOuvert(false));
    return () => {
      a.remove();
      b.remove();
    };
  }, []);
  return ouvert;
}

/**
 * Page défilante. `barre` reste en haut et se détache d'un filet dès que le
 * contenu passe dessous ; `entete` défile avec le reste ; `pied` reste en bas.
 */
export function Page({ children, barre, entete, pied, rafraichir, enCours = false, defile = true }: {
  children: ReactNode; barre?: ReactNode; entete?: ReactNode; pied?: ReactNode; rafraichir?: () => void; enCours?: boolean; defile?: boolean;
}) {
  const marges = useSafeAreaInsets();
  const clavier = useClavier();
  const [tire, setTire] = useState(false);
  const [decolle, setDecolle] = useState(false);
  const liste = useRef<ComponentRef<typeof ScrollView>>(null);
  // Retoucher l'onglet ouvert remonte en haut, comme partout sur iPhone.
  useScrollToTop(liste);
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.fond }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <View style={[s.haut, { paddingTop: marges.top }, decolle && { borderColor: c.trait }]}>
        {barre && <View style={{ paddingHorizontal: 20, paddingTop: 4, paddingBottom: 8 }}>{barre}</View>}
      </View>
      <ScrollView
        ref={liste}
        scrollEnabled={defile}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
        scrollEventThrottle={32}
        onScroll={(e) => setDecolle(e.nativeEvent.contentOffset.y > 6)}
        contentContainerStyle={{ paddingTop: 12, paddingBottom: pied ? 24 : 40, paddingHorizontal: 20, gap: 16 }}
        refreshControl={
          rafraichir ? (
            <RefreshControl
              refreshing={tire && enCours}
              tintColor={c.encre}
              colors={[c.encre]}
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
      {pied && <View style={[s.pied, { paddingBottom: clavier ? 12 : Math.max(marges.bottom, 16) }]}>{pied}</View>}
    </KeyboardAvoidingView>
  );
}

export function retour() {
  if (router.canGoBack()) router.back();
  else router.replace("/");
}

export function Barre({ titre, droite, retour: versRetour = retour }: { titre: string; droite?: ReactNode; retour?: () => void }) {
  return (
    <View style={s.barre}>
      <Pressable onPress={versRetour} hitSlop={12} accessibilityRole="button" accessibilityLabel="Retour" style={s.rond}>
        <ArrowLeft color={c.encre} size={24} />
      </Pressable>
      <T poids="demi" taille={17} style={{ flex: 1, textAlign: "center" }} numberOfLines={1} accessibilityRole="header">
        {titre}
      </T>
      <View style={[s.rond, { alignItems: "flex-end" }]}>{droite}</View>
    </View>
  );
}

/** Le logo officiel est dessiné pour un fond noir : il garde le sien. */
export function Logo({ taille = 44 }: { taille?: number }) {
  return (
    <View style={{ width: taille, height: taille, borderRadius: taille * 0.23, backgroundColor: c.nuit, alignItems: "center", justifyContent: "center" }}>
      <Image source={require("../../assets/logo.png")} style={{ width: taille * 0.8, height: taille * 0.65 }} resizeMode="contain" accessibilityLabel="X Detailing" />
    </View>
  );
}

export function EnTete({ surtitre, titre, droite }: { surtitre: string; titre: string; droite?: ReactNode }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
      <Logo />
      <View style={{ flex: 1 }}>
        <T couleur={c.gris} taille={14}>{surtitre}</T>
        <T poids="gras" taille={24} numberOfLines={1} accessibilityRole="header">{titre}</T>
      </View>
      {droite}
    </View>
  );
}

export function GrandTitre({ children, droite }: { children: string; droite?: ReactNode }) {
  return (
    <View style={s.rangee}>
      <T poids="gras" taille={32} accessibilityRole="header">{children}</T>
      {droite}
    </View>
  );
}
export function Titre({ children, droite }: { children: string; droite?: ReactNode }) {
  return (
    <View style={[s.rangee, { marginTop: 12 }]}>
      <T poids="gras" taille={20} style={{ flexShrink: 1 }} accessibilityRole="header">{children}</T>
      {droite}
    </View>
  );
}
export const Rubrique = ({ children }: { children: string }) => (
  <T poids="gras" taille={20} style={{ marginTop: 12 }} accessibilityRole="header">{children}</T>
);

/** Bloc cerné d'un filet : un formulaire, un récapitulatif. */
export function Carte({ children, style, onPress, label }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; label?: string }) {
  if (!onPress) return <View style={[s.carte, style]}>{children}</View>;
  return (
    <Touche onPress={onPress} accessibilityLabel={label} style={[s.carte, style]}>
      {children}
    </Touche>
  );
}

/** Lignes à même la page, séparées d'un filet. Leur texte s'aligne sur les titres. */
export function Liste({ children }: { children: ReactNode[] }) {
  const lignes = children.filter(Boolean);
  return (
    <View style={{ marginHorizontal: -16 }}>
      {lignes.map((ligne, i) => (
        <View key={i}>
          {i > 0 && <View style={{ height: 1, marginHorizontal: 16, backgroundColor: c.trait }} />}
          {ligne}
        </View>
      ))}
    </View>
  );
}

export type Ton = "accent" | "vert" | "jaune" | "rouge" | "gris" | "orange";
export const TONS: Record<Ton, { fond: string; texte: string }> = {
  accent: { fond: c.accentPale, texte: c.accent },
  vert: { fond: c.vertPale, texte: c.vert },
  jaune: { fond: c.jaunePale, texte: c.jaune },
  rouge: { fond: c.rougePale, texte: c.rouge },
  gris: { fond: c.surface, texte: c.encre },
  orange: { fond: c.orangePale, texte: "#A63F06" },
};
export function Pastille({ children, ton = "accent" }: { children: string; ton?: Ton }) {
  return (
    <View style={{ backgroundColor: TONS[ton].fond, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 4, alignSelf: "flex-start" }}>
      <T poids="demi" taille={13} couleur={TONS[ton].texte} numberOfLines={1}>{children}</T>
    </View>
  );
}

export function Tuile({ icone: Ic, ton: voulu }: { icone: Icone; ton?: Ton }) {
  const teinte = useTeinte();
  const ton = voulu ?? (teinte === c.accent ? "accent" : "gris");
  return (
    <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: TONS[ton].fond, alignItems: "center", justifyContent: "center" }}>
      <Ic color={TONS[ton].texte} size={20} />
    </View>
  );
}

export function Ligne({ icone, ton, titre, detail, onPress, droite }: {
  icone?: Icone; ton?: Ton; titre: string; detail?: string | null; onPress?: () => void; droite?: ReactNode;
}) {
  return (
    <Pressable
      disabled={!onPress}
      onPress={onPress}
      accessibilityRole={onPress ? "button" : undefined}
      style={({ pressed }) => [{ flexDirection: "row", alignItems: "center", gap: 14, padding: 16 }, pressed && { backgroundColor: c.surface }]}
    >
      {icone && <Tuile icone={icone} ton={ton} />}
      <View style={{ flex: 1 }}>
        <T poids="moyen" taille={16}>{titre}</T>
        {!!detail && <T taille={14} couleur={c.gris}>{detail}</T>}
      </View>
      {droite ?? (onPress && <ChevronRight color={c.encre} size={18} />)}
    </Pressable>
  );
}

export function Info({ nom, valeur }: { nom: string; valeur: string }) {
  return (
    <View style={[s.rangee, { gap: 16 }]}>
      <T couleur={c.gris}>{nom}</T>
      <T poids="demi" style={{ flexShrink: 1, textAlign: "right" }}>{valeur}</T>
    </View>
  );
}

export function Chiffre({ icone: Ic, ton, titre, valeur, detail, tonDetail, onPress }: {
  icone: Icone; ton?: Ton; titre: string; valeur: string; detail?: string; tonDetail?: Ton; onPress?: () => void;
}) {
  const teinte = useTeinte();
  return (
    <Carte style={{ flex: 1, gap: 4, backgroundColor: c.surface, borderColor: c.surface }} onPress={onPress} label={`${titre} : ${valeur}`}>
      <View style={{ marginBottom: 10 }}><Ic color={ton ? TONS[ton].texte : teinte} size={22} /></View>
      <T couleur={c.gris} taille={14}>{titre}</T>
      <T poids="gras" taille={24} numberOfLines={1} adjustsFontSizeToFit>{valeur}</T>
      {!!detail && <T taille={13} poids={tonDetail ? "demi" : "normal"} couleur={tonDetail ? TONS[tonDetail].texte : c.gris}>{detail}</T>}
    </Carte>
  );
}

/** Violet pour l'action de l'écran, une seule ; gris pour les autres. */
export function Bouton({ children, onPress, icone: Ic, genre = "plein", enCours = false, inactif = false, style }: {
  children: string; onPress: () => void; icone?: Icone; genre?: "plein" | "pale" | "accent" | "blanc" | "danger"; enCours?: boolean; inactif?: boolean; style?: StyleProp<ViewStyle>;
}) {
  const teinte = useTeinte();
  const g = inactif
    ? { fond: c.surface, texte: c.inactif, presse: c.surface }
    : {
        plein: { fond: c.accent, texte: "#fff", presse: c.accentPresse },
        accent: { fond: c.accentPale, texte: c.accent, presse: c.accentPalePresse },
        pale: { fond: c.surface, texte: c.encre, presse: c.surfaceForte },
        blanc: { fond: "#fff", texte: teinte, presse: c.surfaceForte },
        danger: { fond: c.rougePale, texte: c.rouge, presse: "#FFE1DE" },
      }[genre];
  const bloque = inactif || enCours;
  return (
    <Touche
      vibre={genre !== "pale" && genre !== "accent"}
      onPress={onPress}
      disabled={bloque}
      accessibilityState={{ disabled: bloque, busy: enCours }}
      fondPresse={g.presse}
      style={[s.bouton, { backgroundColor: g.fond }, style]}
    >
      {enCours ? <ActivityIndicator color={g.texte} /> : (
        <>
          {Ic && <Ic color={g.texte} size={20} />}
          <T poids="demi" taille={17} couleur={g.texte} style={{ textAlign: "center", flexShrink: 1 }}>{children}</T>
        </>
      )}
    </Touche>
  );
}

export function BoutonIcone({ icone: Ic, onPress, label }: { icone: Icone; onPress: () => void; label: string }) {
  const teinte = useTeinte();
  return (
    <Touche onPress={onPress} accessibilityLabel={label} fondPresse={c.surfaceForte} style={s.icone}>
      <Ic color={teinte} size={20} />
    </Touche>
  );
}

export function Champ({ nom, icone: Ic, style, onFocus, onBlur, secureTextEntry, ref, ...reste }: TextInputProps & { nom?: string; icone?: Icone; ref?: Ref<ComponentRef<typeof TextInput>> }) {
  const [actif, setActif] = useState(false);
  const [visible, setVisible] = useState(false);
  const teinte = useTeinte();
  const Oeil = visible ? EyeOff : Eye;
  return (
    <View style={{ gap: 8 }}>
      {nom && <T poids="moyen" taille={15}>{nom}</T>}
      <View style={[s.champ, actif && { borderColor: teinte, backgroundColor: c.fond }]}>
        {Ic && <Ic color={teinte} size={20} />}
        <TextInput
          ref={ref}
          accessibilityLabel={nom ?? reste.placeholder}
          placeholderTextColor={c.grisClair}
          selectionColor={teinte}
          maxFontSizeMultiplier={1.4}
          {...reste}
          secureTextEntry={secureTextEntry && !visible}
          onFocus={(e) => {
            setActif(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setActif(false);
            onBlur?.(e);
          }}
          style={[s.saisie, reste.multiline && { minHeight: 92, textAlignVertical: "top" }, style as StyleProp<TextStyle>]}
        />
        {secureTextEntry && (
          <Pressable onPress={() => setVisible(!visible)} hitSlop={12} accessibilityRole="button" accessibilityLabel={visible ? "Masquer le mot de passe" : "Afficher le mot de passe"}>
            <Oeil color={c.gris} size={20} />
          </Pressable>
        )}
      </View>
    </View>
  );
}

export function Choix<V extends string>({ options, valeur, onChange }: { options: { valeur: V; libelle: string }[]; valeur: V; onChange: (v: V) => void }) {
  const teinte = useTeinte();
  return (
    <View style={s.segments} accessibilityRole="tablist">
      {options.map((o) => {
        const actif = o.valeur === valeur;
        return (
          <Pressable key={o.valeur} onPress={() => { vibrer.choix(); onChange(o.valeur); }} accessibilityRole="tab" accessibilityState={{ selected: actif }} style={[s.segment, actif && { backgroundColor: teinte }]}>
            <T poids="moyen" taille={14} couleur={actif ? "#fff" : c.encre} numberOfLines={1}>{o.libelle}</T>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Puce({ children, actif, onPress }: { children: string; actif: boolean; onPress: () => void }) {
  const teinte = useTeinte();
  return (
    <Touche
      onPress={() => {
        vibrer.choix();
        onPress();
      }}
      accessibilityState={{ selected: actif }}
      style={[s.puce, actif && { backgroundColor: teinte }]}
    >
      <T poids="moyen" taille={15} couleur={actif ? "#fff" : c.encre}>{children}</T>
    </Touche>
  );
}
/** `defile` : des filtres, sur une seule ligne qui glisse ; sinon un choix, tout visible. */
export const Puces = ({ children, defile = false }: { children: ReactNode; defile?: boolean }) =>
  defile ? (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ marginHorizontal: -20, flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}>{children}</ScrollView>
  ) : (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{children}</View>
  );

export function Encart({ children, ton = "gris" }: { children: ReactNode; ton?: Ton }) {
  return (
    <View style={{ backgroundColor: TONS[ton].fond, borderRadius: rayon.surface, padding: 16 }}>
      {typeof children === "string" ? <T taille={15} couleur={TONS[ton].texte}>{children}</T> : children}
    </View>
  );
}
/** Rien à montrer : une ligne, ou l'écran entier si un titre l'accompagne. */
export function Vide({ children, icone: Ic, titre }: { children: string; icone?: Icone; titre?: string }) {
  const teinte = useTeinte();
  if (!titre) return <T taille={16} couleur={c.gris}>{children}</T>;
  return (
    <View style={{ alignItems: "center", gap: 6, paddingVertical: 40, paddingHorizontal: 16 }}>
      {Ic && <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: teinte === c.accent ? c.accentPale : c.surface, alignItems: "center", justifyContent: "center", marginBottom: 12 }}><Ic color={teinte} size={30} /></View>}
      <T poids="gras" taille={20} style={{ textAlign: "center" }}>{titre}</T>
      <T couleur={c.gris} style={{ textAlign: "center" }}>{children}</T>
    </View>
  );
}

/** Rond aux initiales : un client, un opérateur, son propre compte. */
export function Avatar({ nom, taille = 48, ton: voulu }: { nom: string; taille?: number; ton?: Ton }) {
  const teinte = useTeinte();
  const ton = voulu ?? (teinte === c.accent ? "accent" : undefined);
  return (
    <View style={{ width: taille, height: taille, borderRadius: taille / 2, backgroundColor: ton ? TONS[ton].fond : c.surface, alignItems: "center", justifyContent: "center" }}>
      <T poids="demi" taille={Math.round(taille * 0.36)} couleur={ton ? TONS[ton].texte : c.encre} maxFontSizeMultiplier={1}>{initiales(nom) || "X"}</T>
    </View>
  );
}
/** Haut d'un onglet de compte : qui est connecté, en grand. */
export function Identite({ nom, detail }: { nom: string; detail?: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 16, paddingVertical: 8 }}>
      <View style={{ flex: 1, gap: 2 }}>
        <T poids="gras" taille={32} accessibilityRole="header" numberOfLines={2}>{nom}</T>
        {!!detail && <T couleur={c.gris}>{detail}</T>}
      </View>
      <Avatar nom={nom} taille={64} />
    </View>
  );
}

/** Formes grises qui respirent, à la place de ce qui arrive. */
export function Squelette({ style }: { style: StyleProp<ViewStyle> }) {
  const [souffle] = useState(() => new Animated.Value(1));
  useEffect(() => {
    const boucle = Animated.loop(Animated.sequence([
      Animated.timing(souffle, { toValue: 0.45, duration: 700, useNativeDriver: Platform.OS !== "web" }),
      Animated.timing(souffle, { toValue: 1, duration: 700, useNativeDriver: Platform.OS !== "web" }),
    ]));
    boucle.start();
    return () => boucle.stop();
  }, [souffle]);
  return <Animated.View style={[{ backgroundColor: c.surfaceForte, borderRadius: 8 }, style, { opacity: souffle }]} />;
}
const Attendre = () => (
  <View accessible accessibilityLabel="Chargement" style={{ gap: 28, marginTop: 8 }}>
    {[0.7, 0.5, 0.62, 0.45].map((l, i) => (
      <View key={i} style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
        <Squelette style={{ width: 48, height: 48, borderRadius: 24 }} />
        <View style={{ flex: 1, gap: 8 }}>
          <Squelette style={{ width: `${l * 100}%`, height: 16 }} />
          <Squelette style={{ width: `${l * 62}%`, height: 12 }} />
        </View>
      </View>
    ))}
  </View>
);

/** Attente ou panne, à la place du contenu ; l'erreur seule s'il y en a déjà. */
export function Etat({ erreur, vide, reessayer }: { erreur: string | null; vide: boolean; reessayer: () => void }) {
  if (erreur)
    return (
      <Carte style={{ gap: 12 }}>
        <T couleur={c.rouge}>{erreur}</T>
        <Bouton genre="pale" onPress={reessayer}>Réessayer</Bouton>
      </Carte>
    );
  return vide ? <Attendre /> : null;
}

const s = StyleSheet.create({
  haut: { backgroundColor: c.fond, borderBottomWidth: 1, borderColor: c.fond, zIndex: 1 },
  pied: { backgroundColor: c.fond, paddingHorizontal: 20, paddingTop: 12, gap: 8, borderTopWidth: 1, borderColor: c.trait },
  barre: { flexDirection: "row", alignItems: "center", minHeight: 44 },
  rond: { width: 44, height: 44, justifyContent: "center" },
  rangee: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  carte: { backgroundColor: c.fond, borderRadius: rayon.surface, borderWidth: 1, borderColor: c.trait, padding: 16 },
  bouton: { minHeight: 56, borderRadius: rayon.surface, flexDirection: "row", gap: 10, alignItems: "center", justifyContent: "center", paddingHorizontal: 16, paddingVertical: 10 },
  icone: { width: 44, height: 44, borderRadius: 22, backgroundColor: c.surface, alignItems: "center", justifyContent: "center" },
  champ: { minHeight: 56, flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: c.surface, borderWidth: 2, borderColor: c.surface, borderRadius: rayon.surface, paddingHorizontal: 14 },
  saisie: { flex: 1, minWidth: 0, minHeight: 52, paddingVertical: 12, fontSize: 17, color: c.encre, outlineWidth: 0 },
  segments: { flexDirection: "row", backgroundColor: c.surface, borderRadius: rayon.pilule, padding: 4 },
  segment: { flex: 1, minHeight: 40, borderRadius: rayon.pilule, alignItems: "center", justifyContent: "center", paddingHorizontal: 2 },
  puce: { minHeight: 44, borderRadius: rayon.pilule, backgroundColor: c.surface, paddingHorizontal: 16, justifyContent: "center" },
});
