/**
 * Plafond d'appels par adresse IP, en mémoire.
 *
 * Chaque instance du serveur tient son propre compte : c'est un frein aux
 * rafales, pas une garantie. Ce qui doit tenir absolument (codes par e-mail,
 * essais) est compté en base.
 */
export function limiteur(max: number, fenetreMs: number) {
  const appels = new Map<string, number[]>();
  return (request: Request) => {
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "inconnue";
    const maintenant = Date.now();
    const recents = (appels.get(ip) ?? []).filter((t) => maintenant - t < fenetreMs);
    recents.push(maintenant);
    appels.set(ip, recents);
    if (appels.size > 500) {
      for (const [cle, dates] of appels) if (dates.every((t) => maintenant - t >= fenetreMs)) appels.delete(cle);
    }
    return recents.length > max;
  };
}
