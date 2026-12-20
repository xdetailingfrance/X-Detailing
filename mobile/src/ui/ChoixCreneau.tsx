import ChevronLeft from "lucide-react-native/icons/chevron-left";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { cleJour, decalerJour, midi, jourLong, moisAnnee, morceauxJour } from "@/lib/format";
import { useRequete } from "@/lib/requete";
import { c, rayon } from "@/lib/theme";
import { BoutonIcone, Champ, Encart, Puce, Puces, T } from "@/ui/base";
import { useTeinte } from "@/ui/teinte";

/** Sept jours à la fois, en bandeau. */
export function ChoixJour({ jour, onChange, horizon }: { jour: string; onChange: (j: string) => void; horizon?: number }) {
  const teinte = useTeinte();
  const aujourdhui = cleJour();
  const [debut, setDebut] = useState(jour && jour > aujourdhui ? jour : aujourdhui);
  const limite = horizon ? decalerJour(aujourdhui, horizon) : null;
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <BoutonIcone icone={ChevronLeft} label="Jours précédents" onPress={() => setDebut(decalerJour(debut, -7) < aujourdhui ? aujourdhui : decalerJour(debut, -7))} />
        <T poids="demi">{moisAnnee(debut)}</T>
        <BoutonIcone icone={ChevronRight} label="Jours suivants" onPress={() => (!limite || decalerJour(debut, 7) <= limite) && setDebut(decalerJour(debut, 7))} />
      </View>
      <View style={{ flexDirection: "row", gap: 5 }}>
        {Array.from({ length: 7 }, (_, i) => decalerJour(debut, i)).map((j) => {
          const { nom, numero } = morceauxJour(j);
          const actif = j === jour;
          const ferme = !!limite && j > limite;
          return (
            <Pressable key={j} disabled={ferme} onPress={() => onChange(j)} accessibilityRole="button" accessibilityLabel={jourLong(midi(j))} accessibilityState={{ selected: actif, disabled: ferme }}
              style={{ flex: 1, alignItems: "center", paddingVertical: 10, borderRadius: rayon.surface, backgroundColor: actif ? teinte : c.surface, opacity: ferme ? 0.4 : 1 }}>
              <T taille={12} couleur={actif ? "#fff" : c.gris}>{nom}</T>
              <T poids="gras" taille={17} couleur={actif ? "#fff" : c.encre}>{numero}</T>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** Jour et heure de départ, côté direction : les horaires de la maison, ou une heure libre. */
export function ChoixCreneau({ valeur, onChange }: { valeur: { jour: string; heure: string }; onChange: (v: { jour: string; heure: string }) => void }) {
  const { donnees, erreur } = useRequete<{ heures: string[] }>(valeur.jour ? `/api/direction/formules?jour=${valeur.jour}` : null);
  const [libre, setLibre] = useState("");
  const saisir = (t: string) => {
    const propre = t.replace(/[^\d:]/g, "").slice(0, 5);
    setLibre(propre);
    onChange({ ...valeur, heure: /^([01]\d|2[0-3]):[0-5]\d$/.test(propre) ? propre : "" });
  };
  return (
    <View style={{ gap: 14 }}>
      <ChoixJour jour={valeur.jour} onChange={(jour) => { setLibre(""); onChange({ jour, heure: "" }); }} />
      {erreur && <Encart ton="rouge">{erreur}</Encart>}
      {valeur.jour !== "" && donnees && (
        <>
          <Puces>{donnees.heures.map((h) => <Puce key={h} actif={valeur.heure === h} onPress={() => { setLibre(""); onChange({ ...valeur, heure: h }); }}>{h}</Puce>)}</Puces>
          <Champ nom="Ou une autre heure" placeholder="14:30" value={libre} onChangeText={saisir} keyboardType="numbers-and-punctuation" />
        </>
      )}
    </View>
  );
}
