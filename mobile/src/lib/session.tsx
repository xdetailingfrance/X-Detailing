import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api, ecouterExpiration, ErreurApi } from "@/lib/api";
import { ecrireJeton, effacerJeton, lireJeton } from "@/lib/stockage";
import { quitterNotifications } from "@/lib/notifications";
import { oublier } from "@/lib/requete";
import { arreterPartage } from "@/lib/trajet";
import type { Compte } from "@/lib/types";

type Session = {
  /** undefined : lecture en cours ; null : personne n'est connecté. */
  compte: Compte | null | undefined;
  /** Jeton présent mais serveur injoignable : on propose de réessayer. */
  erreur: string | null;
  connecter: (email: string, motDePasse: string) => Promise<void>;
  /** Entre avec un jeton déjà délivré : inscription, mot de passe changé. */
  entrer: (jeton: string) => Promise<void>;
  deconnecter: () => Promise<void>;
  recharger: () => Promise<void>;
};

const Contexte = createContext<Session | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [compte, setCompte] = useState<Compte | null | undefined>(undefined);
  const [erreur, setErreur] = useState<string | null>(null);

  const recharger = useCallback(async () => {
    const jeton = await lireJeton();
    setErreur(null);
    if (!jeton) return setCompte(null);
    try {
      setCompte(await api<Compte>("/api/auth/moi"));
    } catch (e) {
      // 401 : ecouterExpiration a déjà fermé la session. Le reste est une
      // panne passagère, qui ne doit pas déconnecter l'opérateur.
      if (!(e instanceof ErreurApi && e.statut === 401)) setErreur(e instanceof Error ? e.message : "Erreur inconnue");
    }
  }, []);

  useEffect(() => {
    ecouterExpiration(() => {
      void arreterPartage();
      void quitterNotifications();
      oublier();
      setCompte(null);
    });
    // Tout l'état est écrit après la lecture du jeton, jamais dans l'effet.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void recharger();
    return () => ecouterExpiration(null);
  }, [recharger]);

  const entrer = useCallback(async (jeton: string) => {
    await ecrireJeton(jeton);
    oublier();
    setCompte(await api<Compte>("/api/auth/moi"));
  }, []);
  const connecter = useCallback(async (email: string, motDePasse: string) => {
    const { jeton } = await api<{ jeton: string }>("/api/auth/mobile", { corps: { email, motDePasse }, sansSession: true });
    await entrer(jeton);
  }, [entrer]);

  const deconnecter = useCallback(async () => {
    await arreterPartage();
    await quitterNotifications();
    await effacerJeton();
    oublier();
    setCompte(null);
  }, []);

  const valeur = useMemo(
    () => ({ compte, erreur, connecter, entrer, deconnecter, recharger }),
    [compte, erreur, connecter, entrer, deconnecter, recharger]
  );
  return <Contexte.Provider value={valeur}>{children}</Contexte.Provider>;
}

export function useSession() {
  const session = useContext(Contexte);
  if (!session) throw new Error("useSession hors de SessionProvider");
  return session;
}
export const usePermission = (permission: string) => useSession().compte?.permissions.includes(permission) ?? false;
