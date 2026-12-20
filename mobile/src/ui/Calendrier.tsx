import ChevronLeft from "lucide-react-native/icons/chevron-left";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import { Pressable, View } from "react-native";
import { cleJour, decalerJour, decalerMois, jourCourtMois, jourLong, lundiDe, midi, moisAnnee, morceauxJour, premierDuMois } from "@/lib/format";
import { c } from "@/lib/theme";
import type { LigneRdv } from "@/lib/types";
import { BoutonIcone, Choix, T } from "@/ui/base";

export type Vue = "jour" | "semaine" | "mois";
const VUES: { valeur: Vue; libelle: string }[] = [
  { valeur: "jour", libelle: "Jour" },
  { valeur: "semaine", libelle: "Semaine" },
  { valeur: "mois", libelle: "Mois" },
];
const MOTS: Record<Vue, { actuel: string; avant: string; apres: string }> = {
  jour: { actuel: "Aujourd'hui", avant: "Jour précédent", apres: "Jour suivant" },
  semaine: { actuel: "Cette semaine", avant: "Semaine précédente", apres: "Semaine suivante" },
  mois: { actuel: "Ce mois-ci", avant: "Mois précédent", apres: "Mois suivant" },
};

/** Les jours à lire : le mois se lit en semaines entières, comme il s'affiche. */
export function joursDe(vue: Vue, jour: string) {
  if (vue === "jour") return [jour];
  const du = lundiDe(vue === "mois" ? premierDuMois(jour) : jour);
  const fin = vue === "mois" ? decalerMois(jour, 1) : decalerJour(du, 7);
  const jours: string[] = [];
  for (let j = du; j < fin || jours.length % 7 !== 0; j = decalerJour(j, 1)) jours.push(j);
  return jours;
}

/** Jour, semaine ou mois, et les flèches pour passer au suivant. */
export function ChoixPeriode({ vue, jour, onVue, onJour }: { vue: Vue; jour: string; onVue: (v: Vue) => void; onJour: (j: string) => void }) {
  const aujourdhui = cleJour();
  const jours = joursDe(vue, jour);
  const actuel = vue === "mois" ? premierDuMois(jour) === premierDuMois(aujourdhui) : jours.includes(aujourdhui);
  const titre = vue === "jour" ? jourLong(midi(jour)) : vue === "mois" ? moisAnnee(jour) : `${jourCourtMois(midi(jours[0]!))} – ${jourCourtMois(midi(jours[6]!))}`;
  const aller = (sens: 1 | -1) => {
    if (vue !== "mois") return onJour(decalerJour(jour, vue === "jour" ? sens : sens * 7));
    const mois = decalerMois(jour, sens);
    onJour(mois === premierDuMois(aujourdhui) ? aujourdhui : mois);
  };
  return (
    <View style={{ gap: 12 }}>
      <Choix options={VUES} valeur={vue} onChange={onVue} />
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <BoutonIcone icone={ChevronLeft} label={MOTS[vue].avant} onPress={() => aller(-1)} />
        <Pressable disabled={actuel} onPress={() => onJour(aujourdhui)} style={{ flex: 1, alignItems: "center" }} accessibilityRole={actuel ? "header" : "button"} accessibilityLabel={actuel ? titre : `${titre}, revenir à aujourd'hui`}>
          <T poids="gras" taille={18} numberOfLines={1}>{titre}</T>
          <T poids="demi" taille={13} couleur={actuel ? c.gris : c.accent}>{actuel ? MOTS[vue].actuel : "Revenir à aujourd'hui"}</T>
        </Pressable>
        <BoutonIcone icone={ChevronRight} label={MOTS[vue].apres} onPress={() => aller(1)} />
      </View>
    </View>
  );
}

/** Le mois entier, un point par rendez-vous ; toucher un jour l'ouvre dessous. */
export function GrilleMois({ jour, rdvs, couleur, onJour }: { jour: string; rdvs: LigneRdv[]; couleur: (r: LigneRdv) => string; onJour: (j: string) => void }) {
  const aujourdhui = cleJour();
  const mois = premierDuMois(jour);
  const jours = joursDe("mois", jour);
  const parJour = new Map<string, LigneRdv[]>();
  for (const r of rdvs) {
    const j = cleJour(r.dateHeure);
    parJour.set(j, [...(parJour.get(j) ?? []), r]);
  }
  return (
    <View>
      <View style={{ flexDirection: "row", paddingBottom: 6 }}>
        {jours.slice(0, 7).map((j) => <T key={j} poids="demi" taille={12} couleur={c.gris} style={{ flex: 1, textAlign: "center" }}>{morceauxJour(j).nom}</T>)}
      </View>
      {Array.from({ length: jours.length / 7 }, (_, s) => (
        <View key={s} style={{ flexDirection: "row", borderTopWidth: 1, borderColor: c.trait }}>
          {jours.slice(s * 7, s * 7 + 7).map((j) => {
            const liste = parJour.get(j) ?? [];
            const choisi = j === jour;
            const horsMois = premierDuMois(j) !== mois;
            return (
              <Pressable
                key={j}
                onPress={() => onJour(j)}
                accessibilityRole="button"
                accessibilityState={{ selected: choisi }}
                accessibilityLabel={`${jourLong(midi(j))}, ${liste.length ? `${liste.length} rendez-vous` : "aucun rendez-vous"}`}
                style={{ flex: 1, minHeight: 58, alignItems: "center", paddingTop: 6, gap: 4 }}
              >
                <View style={{ width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", backgroundColor: choisi ? c.accent : j === aujourdhui ? c.accentPale : "transparent" }}>
                  <T poids={choisi || j === aujourdhui ? "gras" : "moyen"} maxFontSizeMultiplier={1} couleur={choisi ? "#fff" : j === aujourdhui ? c.accent : horsMois ? c.inactif : c.encre}>{morceauxJour(j).numero}</T>
                </View>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 2, height: 10, opacity: horsMois ? 0.5 : 1 }}>
                  {liste.length > 4
                    ? <T poids="gras" taille={11} couleur={c.accent} maxFontSizeMultiplier={1} style={{ lineHeight: 12 }}>{liste.length}</T>
                    : liste.map((r) => <View key={r.id} style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: couleur(r) }} />)}
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}
