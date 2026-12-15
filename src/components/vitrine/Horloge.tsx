"use client";

import { useEffect, useState } from "react";

/*
 * Compte à rebours d'une offre.
 *
 * Le temps restant n'existe que dans le navigateur : rendu côté serveur,
 * il serait figé à l'heure de la génération de la page, et faux pour tout
 * visiteur suivant. Avant le premier calcul, les cases affichent des
 * tirets plutôt qu'un chiffre périmé.
 */

function restant(fin: number) {
  const l = Math.max(0, fin - Date.now());
  const p = (n: number) => String(n).padStart(2, "0");
  return {
    d: p(Math.floor(l / 864e5)),
    h: p(Math.floor(l / 36e5) % 24),
    m: p(Math.floor(l / 6e4) % 60),
    s: p(Math.floor(l / 1e3) % 60),
  };
}

function useRestant(fin: string) {
  const [valeur, setValeur] = useState<ReturnType<typeof restant> | null>(null);
  useEffect(() => {
    const cible = new Date(fin).getTime();
    const battre = () => setValeur(restant(cible));
    battre();
    const minuterie = setInterval(battre, 1000);
    return () => clearInterval(minuterie);
  }, [fin]);
  return valeur;
}

/** Une case du compteur : « d », « h », « m » ou « s ». */
export function Unite({ fin, unite }: { fin: string; unite: "d" | "h" | "m" | "s" }) {
  const valeur = useRestant(fin);
  return <>{valeur ? valeur[unite] : "--"}</>;
}

/** Forme courte, pour une pastille : « 16j 12h 04m ». */
export function RestantCourt({ fin }: { fin: string }) {
  const valeur = useRestant(fin);
  return <>{valeur ? `${valeur.d}j ${valeur.h}h ${valeur.m}m` : "quelques jours"}</>;
}
