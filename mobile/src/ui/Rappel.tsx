import { useEffect, useState } from "react";
import { View } from "react-native";
import { avertir } from "@/lib/actions";
import { jourLong } from "@/lib/format";
import { annulerRappel, lireRappel, poserRappel } from "@/lib/notifications";
import { c } from "@/lib/theme";
import { Puce, Puces, T, Titre } from "@/ui/base";

/** Dans n mois, à dix heures : le même jour, ou le dernier du mois s'il n'existe pas. */
function dansMois(n: number) {
  const d = new Date();
  const jour = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + n);
  d.setDate(Math.min(jour, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
  d.setHours(10, 0, 0, 0);
  return d;
}

/** Le client choisit lui-même quand on lui en reparle. Rien ne part du serveur. */
export function Rappel() {
  const [prevu, setPrevu] = useState<Date | null>(null);
  useEffect(() => {
    void lireRappel().then(setPrevu, () => {});
  }, []);
  const choisir = async (date: Date, actif: boolean) => {
    if (actif) {
      await annulerRappel();
      setPrevu(null);
    } else if (await poserRappel(date)) setPrevu(date);
    else avertir("Notifications désactivées", "Autorisez-les dans les réglages du téléphone pour recevoir ce rappel.");
  };
  return (
    <View style={{ gap: 12 }}>
      <Titre>Me le rappeler</Titre>
      <T couleur={c.gris}>{prevu ? `Rappel prévu ${jourLong(prevu.toISOString()).toLowerCase()}. Touchez à nouveau pour l'annuler.` : "On vous prévient sur ce téléphone dans :"}</T>
      <Puces>
        {[1, 2, 3].map((n) => {
          const date = dansMois(n);
          const actif = prevu?.toDateString() === date.toDateString();
          return <Puce key={n} actif={actif} onPress={() => void choisir(date, actif)}>{`${n} mois`}</Puce>;
        })}
      </Puces>
    </View>
  );
}
