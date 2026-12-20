/** Lecture d'un secteur du réseau saisi par la direction. */
export function lireSecteur(corps: Record<string, unknown> | null): { ok: true; valeur: { nom?: string; kmOfferts?: number; prixKm?: number } } | { ok: false; erreur: string } {
  const nombre = (v: unknown) => Number(String(v).replace(",", "."));
  const valeur: { nom?: string; kmOfferts?: number; prixKm?: number } = {};
  if (typeof corps?.nom === "string") {
    valeur.nom = corps.nom.trim().slice(0, 80);
    if (!valeur.nom) return { ok: false, erreur: "Donnez un nom au secteur." };
  }
  for (const [cle, max, nom] of [["kmOfferts", 200, "kilomètres offerts"], ["prixKm", 20, "prix au kilomètre"]] as const) {
    if (corps?.[cle] == null || corps[cle] === "") continue;
    const n = nombre(corps[cle]);
    if (!Number.isFinite(n) || n < 0 || n > max) return { ok: false, erreur: `${nom[0].toUpperCase()}${nom.slice(1)} : entre 0 et ${max}.` };
    valeur[cle] = Math.round(n * 100) / 100;
  }
  return { ok: true, valeur };
}
