"use client";

/** Appel d'une route du réseau : rend le message d'erreur, ou la réponse. */
export async function envoyer<T = unknown>(chemin: string, methode: string, corps?: unknown): Promise<{ erreur: string } | { valeur: T }> {
  try {
    const reponse = await fetch(chemin, { method: methode, ...(corps instanceof FormData ? { body: corps } : { headers: { "Content-Type": "application/json" }, body: corps === undefined ? undefined : JSON.stringify(corps) }) });
    const lu = await reponse.json().catch(() => null);
    return reponse.ok ? { valeur: lu as T } : { erreur: lu?.error ?? "Action impossible." };
  } catch {
    return { erreur: "Pas de connexion. Réessayez." };
  }
}
export const BOUTON = "rounded-full bg-[var(--accent-2)] px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-40";
