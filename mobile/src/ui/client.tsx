import Camera from "lucide-react-native/icons/camera";
import Check from "lucide-react-native/icons/check";
import MoveHorizontal from "lucide-react-native/icons/move-horizontal";
import Share from "lucide-react-native/icons/share";
import Star from "lucide-react-native/icons/star";
import X from "lucide-react-native/icons/x";
import { StatusBar } from "expo-status-bar";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Image } from "expo-image";
import { Animated, Modal, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { avertir } from "@/lib/actions";
import { api, BASE } from "@/lib/api";
import { partagerPhoto } from "@/lib/pdf";
import { c, rayon } from "@/lib/theme";
import { vibrer } from "@/lib/vibrer";
import type { PhotoLavage } from "@/lib/types";
import { Barre, Logo, T, Touche } from "@/ui/base";
import { Attente } from "@/ui/dessins";

/** Barres de progression : réservation en 4 temps, jour J en 5. */
export function Barres({ rang, total, titre }: { rang: number; total: number; titre?: string }) {
  return (
    <View style={{ flexDirection: "row", gap: 6 }} accessibilityLabel={`Étape ${rang} sur ${total}${titre ? ` : ${titre}` : ""}`}>
      {Array.from({ length: total }, (_, i) => <View key={i} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: i < rang ? c.encre : c.trait }} />)}
    </View>
  );
}

export function EnTeteEtape({ rang, total, retour }: { rang: number; total: number; retour: () => void }) {
  return (
    <View style={{ gap: 12 }}>
      <Barre titre={`Étape ${rang} sur ${total}`} retour={retour} />
      <Barres rang={rang} total={total} />
    </View>
  );
}

export function TitrePage({ children, detail }: { children: string; detail?: string }) {
  return (
    <View style={{ gap: 4 }}>
      <T poids="gras" taille={32} accessibilityRole="header">{children}</T>
      {!!detail && <T couleur={c.gris} taille={17}>{detail}</T>}
    </View>
  );
}

/** Case sélectionnable : catégorie, jour, heure, lieu. */
export function Case({ actif, onPress, label, children, style }: { actif: boolean; onPress: () => void; label: string; children: ReactNode; style?: ViewStyle }) {
  return (
    <Touche
      onPress={() => {
        vibrer.choix();
        onPress();
      }}
      accessibilityLabel={label}
      accessibilityState={{ selected: actif }}
      style={[s.case, actif && s.caseActive, style]}
    >
      {children}
    </Touche>
  );
}

export function Succes({ titre }: { titre: string }) {
  const [echelle] = useState(() => new Animated.Value(0.4));
  useEffect(() => {
    vibrer.succes();
    Animated.spring(echelle, { toValue: 1, useNativeDriver: Platform.OS !== "web", speed: 10, bounciness: 14 }).start();
  }, [echelle]);
  return (
    <View style={{ alignItems: "center", gap: 20, marginTop: 40 }}>
      <Animated.View style={{ transform: [{ scale: echelle }], width: 72, height: 72, borderRadius: 36, backgroundColor: c.vert, alignItems: "center", justifyContent: "center" }}><Check color="#fff" size={36} strokeWidth={3} /></Animated.View>
      <T poids="gras" taille={32} style={{ textAlign: "center" }} accessibilityRole="header">{titre}</T>
    </View>
  );
}

/** Signature demandée sur le téléphone de l'opérateur : en attente, puis verte. */
export function CarteSignature({ signe, titre, detail }: { signe: boolean; titre: string; detail: string }) {
  return (
    <View accessibilityLiveRegion="polite" style={[s.signature, signe && { backgroundColor: c.vertPale }]}>
      {signe ? <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: c.vert, alignItems: "center", justifyContent: "center" }}><Check color="#fff" size={18} strokeWidth={3} /></View> : <Attente />}
      <View style={{ flex: 1 }}>
        <T poids="gras" taille={16}>{titre}</T>
        <T couleur={c.gris} taille={15}>{detail}</T>
      </View>
    </View>
  );
}

const VUES = [["Avant", "Avant"], ["Arrière", "Arrière"], ["Gauche", "Côté gauche"], ["Droite", "Côté droit"], ["Intérieur AV", "Intérieur AV"], ["Intérieur AR", "Intérieur AR"]] as const;
/** Les six vues du tour du véhicule, cochées à mesure que les photos arrivent. */
export function VuesPrises({ photos }: { photos: PhotoLavage[] }) {
  const autres = photos.filter((p) => !VUES.some(([cle]) => cle === p.libelle)).map((p) => [p.chemin, p.libelle] as const);
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", margin: -4.5 }}>
      {[...VUES, ...autres].map(([cle, nom]) => {
        const photo = photos.find((p) => p.libelle === cle || p.chemin === cle);
        return (
          <View key={cle} style={{ width: "33.333%", padding: 4.5 }}>
            <View accessible accessibilityLabel={`${nom} : ${photo ? "photo prise" : "pas encore de photo"}`} style={[s.vue, photo && { borderColor: c.encre }]}>
              {photo && <Image source={{ uri: `${BASE}${photo.chemin}` }} style={[StyleSheet.absoluteFill, { opacity: 0.35 }]} />}
              <Camera color={photo ? c.encre : c.gris} size={21} />
              <T poids="demi" taille={13} couleur={photo ? c.encre : c.gris} style={{ textAlign: "center" }} numberOfLines={1}>{nom}</T>
              {photo && <View style={s.coche}><Check color="#fff" size={12} strokeWidth={3} /></View>}
            </View>
          </View>
        );
      })}
    </View>
  );
}

/** Avant et après, sur la même vue : on glisse le trait. */
export function Comparateur({ avant, apres }: { avant: PhotoLavage; apres: PhotoLavage }) {
  const [largeur, setLargeur] = useState(0);
  const [x, setX] = useState<number | null>(null);
  const depart = useRef({ doigt: 0, trait: 0 });
  const trait = Math.max(0, Math.min(largeur, x ?? largeur / 2));
  return (
    <View
      onStartShouldSetResponder={() => true}
      // Un glissé vers le haut ou le bas reste un défilement de la page.
      onResponderTerminationRequest={() => true}
      onResponderGrant={({ nativeEvent: e }) => {
        depart.current = { doigt: e.pageX, trait };
      }}
      onResponderMove={({ nativeEvent: e }) => setX(depart.current.trait + e.pageX - depart.current.doigt)}
      onLayout={({ nativeEvent: { layout } }) => setLargeur(layout.width)}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={`Comparer avant et après, ${apres.libelle}`}
      accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
      onAccessibilityAction={(e) => setX(trait + (e.nativeEvent.actionName === "increment" ? 0.2 : -0.2) * largeur)}
      style={{ width: "100%", aspectRatio: 1.4, borderRadius: rayon.surface, overflow: "hidden", backgroundColor: c.surface }}
    >
      <Image source={{ uri: `${BASE}${apres.chemin}` }} style={StyleSheet.absoluteFill} contentFit="cover" />
      <View style={{ position: "absolute", top: 0, bottom: 0, left: 0, width: trait, overflow: "hidden" }}>
        <Image source={{ uri: `${BASE}${avant.chemin}` }} style={{ width: largeur, height: "100%" }} contentFit="cover" />
      </View>
      <View style={[s.etiquette, { left: 12, backgroundColor: "rgba(0,0,0,0.65)" }]}><T poids="gras" taille={12} couleur="#fff">Avant</T></View>
      <View style={[s.etiquette, { right: 12, backgroundColor: c.encre }]}><T poids="gras" taille={12} couleur="#fff">Après</T></View>
      <View pointerEvents="none" style={{ position: "absolute", top: 0, bottom: 0, left: trait - 1.5, width: 3, backgroundColor: "#fff" }} />
      <View pointerEvents="none" style={[s.poignee, { left: trait - 21 }]}><MoveHorizontal color={c.encre} size={18} /></View>
    </View>
  );
}
/** Une même vue photographiée avant et après, si elle existe. */
export function vueComparable(avant: PhotoLavage[], apres: PhotoLavage[]) {
  for (const a of apres) {
    const b = avant.find((p) => p.libelle === a.libelle);
    if (b) return { avant: b, apres: a };
  }
  return null;
}

/** Photos en plein écran, qu'on fait glisser. */
export function Visionneuse({ photos, depart, fermer }: { photos: PhotoLavage[]; depart: number; fermer: () => void }) {
  const marges = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [rang, setRang] = useState(depart);
  return (
    <Modal animationType="fade" onRequestClose={fermer} statusBarTranslucent>
      <StatusBar style="light" />
      <View style={{ flex: 1, backgroundColor: c.nuit }}>
        <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} contentOffset={{ x: depart * width, y: 0 }} onMomentumScrollEnd={(e) => setRang(Math.round(e.nativeEvent.contentOffset.x / width))}>
          {photos.map((p) => <Image key={p.chemin} source={{ uri: `${BASE}${p.chemin}` }} style={{ width, height }} contentFit="contain" accessibilityLabel={p.libelle} />)}
        </ScrollView>
        <View pointerEvents="box-none" style={{ position: "absolute", top: marges.top + 8, left: 16, right: 16, flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Touche onPress={fermer} accessibilityLabel="Fermer" style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: "rgba(255,255,255,0.16)", alignItems: "center", justifyContent: "center" }}><X color="#fff" size={22} /></Touche>
          <T poids="demi" taille={17} couleur="#fff" style={{ flex: 1, textAlign: "center" }}>{`${photos[rang]?.libelle ?? ""} · ${rang + 1}/${photos.length}`}</T>
          <Touche onPress={() => void partagerPhoto(photos[rang]!.chemin).catch((e) => avertir("Partage impossible", e instanceof Error ? e.message : undefined))} accessibilityLabel="Partager cette photo" style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: "rgba(255,255,255,0.16)", alignItems: "center", justifyContent: "center" }}><Share color="#fff" size={20} /></Touche>
        </View>
      </View>
    </Modal>
  );
}

/** Une note, une fois. */
export function Etoiles({ id, depart, surNote }: { id: string; depart: number | null; surNote?: () => void }) {
  const [note, setNote] = useState(depart);
  const [envoi, setEnvoi] = useState(false);
  const noter = async (n: number) => {
    if (envoi || note !== null) return;
    vibrer.appui();
    setEnvoi(true);
    setNote(n);
    try {
      await api(`/api/client/reservations/${encodeURIComponent(id)}/note`, { corps: { note: n } });
      surNote?.();
    } catch (e) {
      setNote(null);
      avertir("Note non envoyée", e instanceof Error ? e.message : undefined);
    } finally {
      setEnvoi(false);
    }
  };
  return (
    <View style={{ flexDirection: "row", justifyContent: "center", gap: 8 }}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Pressable key={n} disabled={envoi || note !== null} onPress={() => void noter(n)} accessibilityRole="button" accessibilityLabel={`${n} sur 5`} accessibilityState={{ selected: note !== null && n <= note }} style={{ width: 45, height: 45, alignItems: "center", justifyContent: "center" }}>
          <Star size={32} color={c.encre} fill={note !== null && n <= note ? c.encre : "none"} strokeWidth={1.8} />
        </Pressable>
      ))}
    </View>
  );
}

/** Bandeau qui descend en haut de l'écran, comme une notification. */
export function Bandeau({ message }: { message: { cle: string; texte: string } | null }) {
  const marges = useSafeAreaInsets();
  const [y] = useState(() => new Animated.Value(0));
  const cle = message?.cle;
  useEffect(() => {
    if (!cle) return;
    y.setValue(0);
    const suite = Animated.sequence([
      Animated.timing(y, { toValue: 1, duration: 320, useNativeDriver: true }),
      Animated.delay(4200),
      Animated.timing(y, { toValue: 0, duration: 280, useNativeDriver: true }),
    ]);
    suite.start();
    return () => suite.stop();
  }, [cle, y]);
  if (!message) return null;
  return (
    <Animated.View pointerEvents="none" accessibilityLiveRegion="assertive" style={[s.bandeau, { top: marges.top + 8, opacity: y, transform: [{ translateY: y.interpolate({ inputRange: [0, 1], outputRange: [-110, 0] }) }] }]}>
      <Logo taille={40} />
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
          <T poids="gras" taille={14}>X Detailing</T>
          <T taille={13} couleur={c.gris}>maintenant</T>
        </View>
        <T taille={15}>{message.texte}</T>
      </View>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  // Le filet est toujours là, pour que rien ne bouge au moment du choix.
  case: { backgroundColor: c.surface, borderWidth: 2, borderColor: c.surface, borderRadius: rayon.surface, alignItems: "center", justifyContent: "center" },
  caseActive: { backgroundColor: c.fond, borderColor: c.encre },
  signature: { flexDirection: "row", alignItems: "center", gap: 14, padding: 16, borderRadius: rayon.surface, backgroundColor: c.surface },
  vue: { aspectRatio: 1, borderRadius: rayon.surface, borderWidth: 2, borderColor: c.surface, backgroundColor: c.surface, alignItems: "center", justifyContent: "center", gap: 6, overflow: "hidden" },
  coche: { position: "absolute", top: 6, right: 6, width: 20, height: 20, borderRadius: 10, backgroundColor: c.encre, alignItems: "center", justifyContent: "center" },
  etiquette: { position: "absolute", top: 12, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 5 },
  poignee: { position: "absolute", top: "50%", marginTop: -21, width: 42, height: 42, borderRadius: 21, backgroundColor: "#fff", alignItems: "center", justifyContent: "center", shadowColor: "#000", shadowOpacity: 0.2, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 4 },
  bandeau: { position: "absolute", left: 10, right: 10, zIndex: 20, flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: 16, backgroundColor: "#fff", shadowColor: "#000", shadowOpacity: 0.16, shadowRadius: 16, shadowOffset: { width: 0, height: 4 }, elevation: 10 },
});
