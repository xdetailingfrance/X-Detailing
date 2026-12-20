import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import Camera from "lucide-react-native/icons/camera";
import Check from "lucide-react-native/icons/check";
import Plus from "lucide-react-native/icons/plus";
import { useState } from "react";
import { Image } from "expo-image";
import { ActivityIndicator, Platform, Pressable, View } from "react-native";
import { avertir } from "@/lib/actions";
import type { PhotoLocale } from "@/lib/brouillon";
import { pluriel } from "@/lib/format";
import { c, rayon } from "@/lib/theme";
import type { Photo, PhotoLavage } from "@/lib/types";
import { T } from "@/ui/base";
import { sourcePhoto, useEntetes, Visionneuse } from "@/ui/Visionneuse";

/** Les six vues demandées sur les maquettes ; d'autres peuvent s'ajouter. */
export const VUES = ["Avant", "Arrière", "Gauche", "Droite", "Intérieur AV", "Intérieur AR"];
export const vuesManquantes = (locales: PhotoLocale[], envoyees: Photo[]) =>
  VUES.filter((v) => !locales.some((p) => p.libelle === v) && !envoyees.some((p) => p.libelle === v));

async function prendre(): Promise<string | null> {
  let resultat: ImagePicker.ImagePickerResult;
  if (Platform.OS === "web") {
    resultat = await ImagePicker.launchImageLibraryAsync({ mediaTypes: "images" });
  } else {
    const { granted } = await ImagePicker.requestCameraPermissionsAsync();
    if (!granted) {
      avertir("Appareil photo bloqué", "Autorisez l'appareil photo dans les réglages du téléphone.");
      return null;
    }
    resultat = await ImagePicker.launchCameraAsync({ mediaTypes: "images" });
  }
  const image = resultat.canceled ? null : resultat.assets[0];
  if (!image) return null;
  // Réduite avant l'envoi : une photo brute dépasse la limite du serveur et
  // met une minute à partir depuis un parking.
  const contexte = ImageManipulator.manipulate(image.uri);
  if (Math.max(image.width, image.height) > 1800) {
    contexte.resize(image.width >= image.height ? { width: 1800 } : { height: 1800 });
  }
  return (await (await contexte.renderAsync()).saveAsync({ compress: 0.75, format: SaveFormat.JPEG })).uri;
}

const nouvelId = () => String(Date.now());

export function GrillePhotos({ titre, chemin, locales, envoyees, ajouter, retirer, supprimer }: {
  titre: string;
  /** Adresse des photos déjà envoyées, sans leur clé. */
  chemin: string;
  locales: PhotoLocale[]; envoyees: Photo[];
  ajouter: (p: PhotoLocale) => void; retirer: (id: string) => void;
  /** Retire du dossier une photo déjà envoyée. */
  supprimer: (cle: string) => void;
}) {
  const [enCours, setEnCours] = useState<string | null>(null);
  const enTetes = useEntetes();
  const [vue, setVue] = useState<{ photo: PhotoLavage; refaire: () => void } | null>(null);
  const autres = [
    ...envoyees.filter((p) => !VUES.includes(p.libelle)).map((p) => p.libelle),
    ...locales.filter((p) => !VUES.includes(p.libelle)).map((p) => p.libelle),
  ];
  const prises = VUES.length - vuesManquantes(locales, envoyees).length;

  const toucher = async (libelle: string) => {
    const locale = locales.find((p) => p.libelle === libelle);
    if (locale) {
      return setVue({ photo: { libelle, chemin: locale.uri }, refaire: () => retirer(locale.id) });
    }
    const envoyee = envoyees.find((p) => p.libelle === libelle);
    if (envoyee) {
      return setVue({ photo: { libelle, chemin: `${chemin}/${envoyee.cle}` }, refaire: () => supprimer(envoyee.cle) });
    }
    setEnCours(libelle);
    try {
      const uri = await prendre();
      if (uri) ajouter({ id: nouvelId(), uri, libelle });
    } catch {
      avertir("Photo impossible", "Réessayez.");
    } finally {
      setEnCours(null);
    }
  };
  const suivante = `Détail ${autres.length + 1}`;

  return (
    <View style={{ gap: 10 }}>
      {vue && <Visionneuse photos={[vue.photo]} depart={0} fermer={() => setVue(null)} action={{ titre: "Retirer et refaire", faire: () => { setVue(null); vue.refaire(); } }} />}
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <T poids="gras" taille={17}>{titre}</T>
        <T poids="demi" taille={14} couleur={prises === VUES.length ? c.vert : c.jaune}>{`${prises} / ${VUES.length} prises`}</T>
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", marginHorizontal: -4 }}>
        {[...VUES, ...autres, suivante].map((libelle) => {
          const locale = locales.find((p) => p.libelle === libelle);
          const envoyee = envoyees.find((p) => p.libelle === libelle);
          const apercu = locale?.uri ?? (envoyee?.disponible ? `${chemin}/${envoyee.cle}` : null);
          const faite = !!locale || envoyees.some((p) => p.libelle === libelle);
          const ajout = libelle === suivante;
          const Ic = ajout ? Plus : Camera;
          return (
            <View key={libelle} style={{ width: "33.333%", padding: 4 }}>
              <Pressable
                onPress={() => void toucher(libelle)}
                disabled={enCours !== null}
                accessibilityRole="button"
                accessibilityLabel={ajout ? "Ajouter une photo de détail" : `${libelle}${faite ? ", voir la photo" : ", à prendre"}`}
                style={{ aspectRatio: 1, borderRadius: rayon.surface, borderWidth: 2, borderColor: faite ? c.accent : c.surface, backgroundColor: c.surface, alignItems: "center", justifyContent: "center", overflow: "hidden", gap: 5 }}
              >
                {apercu && enTetes && <Image source={sourcePhoto(apercu, enTetes)} style={{ position: "absolute", inset: 0, opacity: 0.45 }} contentFit="cover" />}
                {enCours === libelle ? <ActivityIndicator color={c.accent} /> : faite ? <Check color={c.accent} size={22} strokeWidth={3} /> : <Ic color={c.accent} size={22} />}
                <T poids="demi" taille={13} couleur={faite ? c.encre : c.gris} style={{ textAlign: "center" }}>{ajout ? "Détail" : libelle}</T>
              </Pressable>
            </View>
          );
        })}
      </View>
      {envoyees.length > 0 && <T taille={13} couleur={c.gris}>{`${pluriel(envoyees.length, "photo")} déjà au dossier`}</T>}
    </View>
  );
}
