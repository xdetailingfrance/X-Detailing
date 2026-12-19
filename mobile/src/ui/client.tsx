import Camera from "lucide-react-native/icons/camera";
import Check from "lucide-react-native/icons/check";
import MoveHorizontal from "lucide-react-native/icons/move-horizontal";
import Star from "lucide-react-native/icons/star";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Animated, Image, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { avertir } from "@/lib/actions";
import { api, BASE } from "@/lib/api";
import { cc } from "@/lib/theme";
import type { PhotoLavage } from "@/lib/types";
import { Barre, T } from "@/ui/base";
import { Attente } from "@/ui/dessins";

/** Barres de progression : réservation en 4 temps, jour J en 5. */
export function Barres({ rang, total, titre }: { rang: number; total: number; titre?: string }) {
  return (
    <View style={{ flexDirection: "row", gap: 6 }} accessibilityLabel={`Étape ${rang} sur ${total}${titre ? ` : ${titre}` : ""}`}>
      {Array.from({ length: total }, (_, i) => <View key={i} style={{ flex: 1, height: 4.5, borderRadius: 3, backgroundColor: i < rang ? cc.violet : cc.trait }} />)}
    </View>
  );
}

export function EnTeteEtape({ rang, total, retour }: { rang: number; total: number; retour: () => void }) {
  return (
    <View style={{ gap: 18 }}>
      <Barre titre={`Étape ${rang} sur ${total}`} retour={retour} discret />
      <Barres rang={rang} total={total} />
    </View>
  );
}

export function TitrePage({ children, detail }: { children: string; detail?: string }) {
  return (
    <View style={{ gap: 2 }}>
      <T poids="tresGras" taille={27} style={{ letterSpacing: -0.4 }} accessibilityRole="header">{children}</T>
      {!!detail && <T couleur={cc.gris} taille={14.5}>{detail}</T>}
    </View>
  );
}

/** Case sélectionnable : catégorie, jour, heure, lieu. */
export function Case({ actif, onPress, label, children, style, clair = false }: { actif: boolean; onPress: () => void; label: string; children: ReactNode; style?: object; clair?: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: actif }} style={[s.case, clair && { backgroundColor: cc.fond }, actif && s.caseActive, style]}>
      {children}
    </Pressable>
  );
}

export function Succes({ titre }: { titre: string }) {
  return (
    <View style={{ alignItems: "center", gap: 20, marginTop: 40 }}>
      <View style={{ width: 95, height: 95, borderRadius: 48, backgroundColor: cc.vertPale, alignItems: "center", justifyContent: "center" }}>
        <View style={{ width: 63, height: 63, borderRadius: 32, backgroundColor: cc.vertVif, alignItems: "center", justifyContent: "center" }}><Check color="#fff" size={32} strokeWidth={3} /></View>
      </View>
      <T poids="tresGras" taille={27} style={{ textAlign: "center", letterSpacing: -0.4 }} accessibilityRole="header">{titre}</T>
    </View>
  );
}

/** Signature demandée sur le téléphone de l'opérateur : en attente, puis verte. */
export function CarteSignature({ signe, titre, detail }: { signe: boolean; titre: string; detail: string }) {
  return (
    <View accessibilityLiveRegion="polite" style={[s.signature, signe && { backgroundColor: cc.vertPale, borderColor: "#B5DFC3" }]}>
      {signe ? <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: cc.vertVif, alignItems: "center", justifyContent: "center" }}><Check color="#fff" size={18} strokeWidth={3} /></View> : <Attente />}
      <View style={{ flex: 1 }}>
        <T poids="gras" taille={15.5}>{titre}</T>
        <T couleur={cc.gris} taille={14.5}>{detail}</T>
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
            <View accessible accessibilityLabel={`${nom} : ${photo ? "photo prise" : "pas encore de photo"}`} style={[s.vue, photo && { borderStyle: "solid", borderColor: cc.violet, backgroundColor: cc.violetPale }]}>
              {photo && <Image source={{ uri: `${BASE}${photo.chemin}` }} style={[StyleSheet.absoluteFill, { opacity: 0.35 }]} />}
              <Camera color={photo ? cc.violet : "#77737F"} size={21} />
              <T poids="demi" taille={13} couleur={photo ? "#3B1588" : "#5E5A67"} style={{ textAlign: "center" }} numberOfLines={1}>{nom}</T>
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
      style={{ width: "100%", aspectRatio: 1.4, borderRadius: 18, overflow: "hidden", backgroundColor: cc.violetPale }}
    >
      <Image source={{ uri: `${BASE}${apres.chemin}` }} style={StyleSheet.absoluteFill} resizeMode="cover" />
      <View style={{ position: "absolute", top: 0, bottom: 0, left: 0, width: trait, overflow: "hidden" }}>
        <Image source={{ uri: `${BASE}${avant.chemin}` }} style={{ width: largeur, height: "100%" }} resizeMode="cover" />
      </View>
      <View style={[s.etiquette, { left: 12, backgroundColor: "#55525C" }]}><T poids="gras" taille={11.5} couleur="#fff" style={{ letterSpacing: 0.8 }}>AVANT</T></View>
      <View style={[s.etiquette, { right: 12, backgroundColor: cc.violet }]}><T poids="gras" taille={11.5} couleur="#fff" style={{ letterSpacing: 0.8 }}>APRÈS</T></View>
      <View pointerEvents="none" style={{ position: "absolute", top: 0, bottom: 0, left: trait - 1.5, width: 3, backgroundColor: "#fff" }} />
      <View pointerEvents="none" style={[s.poignee, { left: trait - 21 }]}><MoveHorizontal color={cc.violet} size={18} /></View>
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

/** Une note, une fois. */
export function Etoiles({ id, depart, surNote }: { id: string; depart: number | null; surNote?: () => void }) {
  const [note, setNote] = useState(depart);
  const [envoi, setEnvoi] = useState(false);
  const noter = async (n: number) => {
    if (envoi || note !== null) return;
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
          <Star size={32} color="#EE8A10" fill={note !== null && n <= note ? "#EE8A10" : "none"} strokeWidth={1.8} />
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
      <View style={{ width: 40, height: 40, borderRadius: 10, backgroundColor: cc.nuit, alignItems: "center", justifyContent: "center" }}><Image source={require("../../assets/logo.png")} style={{ width: 34, height: 28 }} resizeMode="contain" /></View>
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
          <T poids="gras" taille={14}>X Detailing</T>
          <T taille={13} couleur={cc.gris}>maintenant</T>
        </View>
        <T taille={14.5}>{message.texte}</T>
      </View>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  case: { backgroundColor: cc.carte, borderWidth: 1, borderColor: cc.trait, borderRadius: 13, alignItems: "center", justifyContent: "center" },
  caseActive: { backgroundColor: cc.violetPale, borderColor: cc.violet },
  signature: { flexDirection: "row", alignItems: "center", gap: 14, padding: 16, borderRadius: 18, borderWidth: 1, borderColor: cc.trait, backgroundColor: cc.carte },
  vue: { aspectRatio: 1, borderRadius: 16, borderWidth: 1.2, borderStyle: "dashed", borderColor: "#CBC8D4", backgroundColor: cc.carte, alignItems: "center", justifyContent: "center", gap: 7, overflow: "hidden" },
  coche: { position: "absolute", top: 7, right: 7, width: 20, height: 20, borderRadius: 10, backgroundColor: cc.violet, alignItems: "center", justifyContent: "center" },
  etiquette: { position: "absolute", top: 12, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6 },
  poignee: { position: "absolute", top: "50%", marginTop: -21, width: 42, height: 42, borderRadius: 21, backgroundColor: "#fff", alignItems: "center", justifyContent: "center", shadowColor: "#000", shadowOpacity: 0.2, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 4 },
  bandeau: { position: "absolute", left: 9, right: 9, zIndex: 20, flexDirection: "row", alignItems: "center", gap: 12, padding: 13, borderRadius: 20, backgroundColor: "rgba(254,254,254,0.97)", shadowColor: "#000", shadowOpacity: 0.18, shadowRadius: 18, shadowOffset: { width: 0, height: 6 }, elevation: 10 },
});
