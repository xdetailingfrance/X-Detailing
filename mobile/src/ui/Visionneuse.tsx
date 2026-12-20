import { Image } from "expo-image";
import { StatusBar } from "expo-status-bar";
import Share from "lucide-react-native/icons/share";
import X from "lucide-react-native/icons/x";
import { useEffect, useRef, useState, type ComponentRef } from "react";
import { Modal, ScrollView, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { avertir } from "@/lib/actions";
import { BASE, entetes } from "@/lib/api";
import { partagerPhoto } from "@/lib/pdf";
import { c } from "@/lib/theme";
import type { PhotoLavage } from "@/lib/types";
import { Bouton, T, Touche, type Icone } from "@/ui/base";

/** Les en-têtes de la session : les photos d'un dossier sont privées. */
export function useEntetes() {
  const [enTetes, setEnTetes] = useState<Record<string, string> | null>(null);
  useEffect(() => void entetes().then(setEnTetes, () => setEnTetes({})), []);
  return enTetes;
}
/** `chemin` : une route du serveur, ou une photo encore sur le téléphone. */
export const sourcePhoto = (chemin: string, enTetes: Record<string, string>) => (chemin.startsWith("/") ? { uri: `${BASE}${chemin}`, headers: enTetes } : { uri: chemin });

const Rond = ({ icone: Ic, label, onPress }: { icone: Icone; label: string; onPress: () => void }) => (
  <Touche onPress={onPress} accessibilityLabel={label} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: "rgba(60,60,60,0.75)", alignItems: "center", justifyContent: "center" }}><Ic color="#fff" size={21} /></Touche>
);

/** Photos en plein écran : on glisse de l'une à l'autre, on écarte les doigts pour agrandir. */
export function Visionneuse({ photos, depart, fermer, action }: {
  photos: PhotoLavage[]; depart: number; fermer: () => void; action?: { titre: string; faire: () => void };
}) {
  const marges = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const enTetes = useEntetes();
  const [rang, setRang] = useState(depart);
  const bande = useRef<ComponentRef<typeof ScrollView>>(null);
  const photo = photos[rang];
  return (
    <Modal animationType="fade" onRequestClose={fermer} statusBarTranslucent>
      <StatusBar style="light" />
      <View style={{ flex: 1, backgroundColor: c.nuit }}>
        <ScrollView ref={bande} horizontal pagingEnabled showsHorizontalScrollIndicator={false} scrollEventThrottle={32} contentOffset={{ x: depart * width, y: 0 }} onLayout={() => bande.current?.scrollTo({ x: rang * width, animated: false })} onScroll={(e) => setRang(Math.max(0, Math.min(photos.length - 1, Math.round(e.nativeEvent.contentOffset.x / width))))}>
          {photos.map((p) => (
            <ScrollView key={p.chemin} style={{ width }} maximumZoomScale={4} minimumZoomScale={1} centerContent showsHorizontalScrollIndicator={false} showsVerticalScrollIndicator={false}>
              {enTetes && <Image source={sourcePhoto(p.chemin, enTetes)} style={{ width, height }} contentFit="contain" transition={150} accessibilityLabel={p.libelle} />}
            </ScrollView>
          ))}
        </ScrollView>
        <View pointerEvents="box-none" style={{ position: "absolute", top: marges.top + 8, left: 16, right: 16, flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Rond icone={X} label="Fermer" onPress={fermer} />
          <T poids="demi" taille={17} couleur="#fff" style={{ flex: 1, textAlign: "center" }}>{`${photo?.libelle ?? ""}${photos.length > 1 ? ` · ${rang + 1}/${photos.length}` : ""}`}</T>
          <Rond icone={Share} label="Partager cette photo" onPress={() => photo && void partagerPhoto(photo.chemin).catch((e) => avertir("Partage impossible", e instanceof Error ? e.message : undefined))} />
        </View>
        {action && <View style={{ position: "absolute", left: 20, right: 20, bottom: Math.max(marges.bottom, 16) + 8 }}><Bouton genre="blanc" onPress={action.faire}>{action.titre}</Bouton></View>}
      </View>
    </Modal>
  );
}
