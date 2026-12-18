import { useEffect, useState } from "react";
/** La valeur, une fois la frappe posée : une recherche n'interroge pas le serveur à chaque lettre. */
export function useDiffere<T>(valeur: T, delai = 350) {
  const [stable, setStable] = useState(valeur);
  useEffect(() => {
    const t = setTimeout(() => setStable(valeur), delai);
    return () => clearTimeout(t);
  }, [valeur, delai]);
  return stable;
}
