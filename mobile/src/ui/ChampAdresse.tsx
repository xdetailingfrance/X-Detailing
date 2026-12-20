import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { api } from "@/lib/api";
import { c, rayon } from "@/lib/theme";
import type { Lieu } from "@/lib/types";
import { Champ, T } from "@/ui/base";

export const ecrireLieu = (l: Lieu) => `${l.adresse}, ${l.codePostal} ${l.ville}`;

/** « 12 rue des Fleurs, 33000 Bordeaux », écrit en entier à la main. */
export function lireLieu(texte: string): Lieu | null {
  const m = /^(.{4,}?)[,\s]+(\d{5})\s+(\D{2,})$/.exec(texte.trim());
  return m ? { adresse: m[1]!.trim().slice(0, 160), codePostal: m[2]!, ville: m[3]!.trim().slice(0, 80) } : null;
}

/** Un seul champ, et les adresses qui lui correspondent. */
export function ChampAdresse({ texte, choisi, connues, onTexte, onChoix }: {
  texte: string; choisi: boolean; connues: Lieu[]; onTexte: (t: string) => void; onChoix: (l: Lieu) => void;
}) {
  const [trouvees, setTrouvees] = useState<{ q: string; adresses: Lieu[] } | null>(null);
  const q = texte.trim();
  const cherche = !choisi && q.length >= 4;

  useEffect(() => {
    if (!cherche) return;
    let actif = true;
    const t = setTimeout(() => {
      api<{ adresses: Lieu[] }>(`/api/reservation/adresses?q=${encodeURIComponent(q)}`, { sansSession: true })
        .then((r) => actif && setTrouvees({ q, adresses: r.adresses }))
        // Recherche en panne : l'adresse s'écrit en entier, avec son code postal.
        .catch(() => actif && setTrouvees({ q, adresses: [] }));
    }, 300);
    return () => {
      actif = false;
      clearTimeout(t);
    };
  }, [cherche, q]);

  const liste = choisi ? [] : q.length === 0 ? connues : cherche ? (trouvees?.adresses ?? []) : [];
  const rien = cherche && trouvees?.q === q && trouvees.adresses.length === 0;
  return (
    <View style={{ gap: 8 }}>
      <Champ nom="Adresse du véhicule" placeholder="Numéro, rue, ville" value={texte} onChangeText={onTexte} autoCorrect={false} autoComplete="street-address" textContentType="fullStreetAddress" maxLength={200} />
      {liste.length > 0 && (
        <View style={{ borderWidth: 1, borderColor: c.trait, borderRadius: rayon.surface, overflow: "hidden" }}>
          {liste.map((l, i) => (
            <Pressable key={ecrireLieu(l)} onPress={() => onChoix(l)} accessibilityRole="button" style={({ pressed }) => ({ paddingHorizontal: 15, paddingVertical: 11, borderTopWidth: i ? 1 : 0, borderColor: c.trait, backgroundColor: pressed ? c.surface : c.fond })}>
              <T poids="demi" taille={15}>{l.adresse}</T>
              <T taille={13} couleur={c.gris}>{`${l.codePostal} ${l.ville}`}</T>
            </Pressable>
          ))}
        </View>
      )}
      {rien && <T taille={14} couleur={c.gris}>Aucune adresse trouvée. Écrivez-la en entier : 12 rue des Fleurs, 33000 Bordeaux.</T>}
    </View>
  );
}
