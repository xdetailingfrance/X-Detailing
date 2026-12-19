import AsyncStorage from "@react-native-async-storage/async-storage";
import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Ce que l'opérateur a saisi et qui n'est pas encore au serveur : photos
 * prises, dégâts cochés, étapes faites. Gardé sur le téléphone, pour qu'un
 * appel reçu ou une appli fermée devant le client ne fasse rien perdre.
 * `null` : rien de saisi ici, c'est le dossier du serveur qui vaut.
 */
export type PhotoLocale = { id: string; uri: string; libelle: string };
export type Brouillon = { avant: PhotoLocale[]; apres: PhotoLocale[]; degats: string[] | null; faites: string[] | null };
const VIDE: Brouillon = { avant: [], apres: [], degats: null, faites: null };

export function useBrouillon(rdvId: string) {
  const cle = `xd_brouillon_${rdvId}`;
  const [brouillon, setBrouillon] = useState<Brouillon>(VIDE);
  const courant = useRef(VIDE);

  useEffect(() => {
    let actif = true;
    void AsyncStorage.getItem(cle).then((brut) => {
      if (!actif) return;
      courant.current = brut ? { ...VIDE, ...JSON.parse(brut) } : VIDE;
      setBrouillon(courant.current);
    });
    return () => {
      actif = false;
    };
  }, [cle]);

  const modifier = useCallback(
    async (change: (b: Brouillon) => Partial<Brouillon>) => {
      courant.current = { ...courant.current, ...change(courant.current) };
      setBrouillon(courant.current);
      await AsyncStorage.setItem(cle, JSON.stringify(courant.current));
    },
    [cle]
  );
  const effacer = useCallback(() => AsyncStorage.removeItem(cle), [cle]);
  return { brouillon, courant, modifier, effacer };
}
