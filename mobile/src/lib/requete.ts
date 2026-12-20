import { useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { api } from "@/lib/api";

/** Dernières réponses, pour rouvrir un écran sans attente. Vidée à chaque changement de compte. */
const memoire = new Map<string, unknown>();
export const oublier = () => memoire.clear();

/**
 * Lecture d'une route, rejouée à chaque retour sur l'écran : un dossier
 * modifié ailleurs (site, collègue, Stripe) ne reste pas affiché périmé.
 * `null` suspend la lecture. `garder` montre d'abord la dernière réponse connue,
 * relue aussitôt : pas pour ce qui se périme vite, comme les créneaux libres.
 */
export function useRequete<T>(chemin: string | null, garder = false) {
  const [etat, setEtat] = useState<{ chemin: string | null; donnees: T | null; erreur: string | null }>({
    chemin: null,
    donnees: null,
    erreur: null,
  });
  const [chargement, setChargement] = useState(false);
  const tour = useRef(0);

  const recharger = useCallback(async () => {
    if (!chemin) return;
    const moi = ++tour.current;
    setChargement(true);
    try {
      const donnees = await api<T>(chemin);
      if (moi === tour.current) {
        if (garder) memoire.set(chemin, donnees);
        setEtat({ chemin, donnees, erreur: null });
      }
    } catch (e) {
      const erreur = e instanceof Error ? e.message : "Erreur inconnue";
      // Les données déjà lues restent à l'écran, avec l'erreur au-dessus.
      if (moi === tour.current) setEtat((p) => ({ chemin, donnees: p.chemin === chemin ? p.donnees : null, erreur }));
    } finally {
      if (moi === tour.current) setChargement(false);
    }
  }, [chemin, garder]);

  useFocusEffect(
    useCallback(() => {
      void recharger();
      return () => {
        tour.current++;
        setChargement(false);
      };
    }, [recharger])
  );

  const aJour = etat.chemin === chemin;
  return {
    donnees: aJour ? etat.donnees : garder && chemin ? ((memoire.get(chemin) as T | undefined) ?? null) : null,
    erreur: aJour ? etat.erreur : null,
    chargement,
    recharger,
    poser: useCallback((donnees: T) => setEtat({ chemin, donnees, erreur: null }), [chemin]),
  };
}
