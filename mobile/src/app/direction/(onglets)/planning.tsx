import { router } from "expo-router";
import ChevronLeft from "lucide-react-native/icons/chevron-left";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import Plus from "lucide-react-native/icons/plus";
import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { cleJour, decalerJour, heure, minutesDuJour, moisAnnee, morceauxJour } from "@/lib/format";
import { useRequete } from "@/lib/requete";
import { c, couleurOperateur } from "@/lib/theme";
import type { LigneRdv } from "@/lib/types";
import { BoutonIcone, Etat, Puce, T, Touche } from "@/ui/base";

type Planning = { aujourdhui: string; jours: string[]; operateurs: { id: string; prenom: string }[]; rendezVous: LigneRdv[] };
const HEURE = 62; // points par heure

/** Répartit les rendez-vous simultanés côte à côte dans la colonne du jour. */
function colonnes(rdvs: LigneRdv[]) {
  const resultat: { rdv: LigneRdv; debut: number; fin: number; colonne: number; sur: number }[] = [];
  let groupe: typeof resultat = [];
  let finGroupe = -1;
  const clore = () => {
    const sur = Math.max(0, ...groupe.map((g) => g.colonne)) + 1;
    groupe.forEach((g) => (g.sur = sur));
    resultat.push(...groupe);
    groupe = [];
  };
  for (const rdv of [...rdvs].sort((a, b) => a.dateHeure.localeCompare(b.dateHeure))) {
    const debut = minutesDuJour(rdv.dateHeure);
    const fin = debut + Math.max(rdv.dureeMinutes, 30);
    if (debut >= finGroupe) clore();
    let colonne = 0;
    while (groupe.some((g) => g.colonne === colonne && g.fin > debut)) colonne++;
    groupe.push({ rdv, debut, fin, colonne, sur: 1 });
    finGroupe = Math.max(finGroupe, fin);
  }
  clore();
  return resultat;
}

export default function PlanningDirection() {
  const marges = useSafeAreaInsets();
  const [du, setDu] = useState(cleJour());
  const { donnees, erreur, recharger } = useRequete<Planning>(`/api/direction/planning?du=${du}&jours=3`, true);
  const rdvs = donnees?.rendezVous ?? [];
  const ordre = donnees?.operateurs.map((o) => o.id) ?? [];
  const sansOperateur = rdvs.some((r) => !r.operateur);
  // 8 h – 19 h, élargi si un rendez-vous déborde.
  const premiere = Math.min(8, ...rdvs.map((r) => Math.floor(minutesDuJour(r.dateHeure) / 60)));
  const derniere = Math.min(24, Math.max(19, ...rdvs.map((r) => Math.ceil((minutesDuJour(r.dateHeure) + r.dureeMinutes) / 60))));
  const heures = Array.from({ length: derniere - premiere + 1 }, (_, i) => premiere + i);

  return (
    <View style={{ flex: 1, backgroundColor: "#fff" }}>
      <View style={{ backgroundColor: c.fond, paddingTop: marges.top + 8, paddingHorizontal: 16, paddingBottom: 12, gap: 10 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <BoutonIcone icone={ChevronLeft} label="Jours précédents" onPress={() => setDu(decalerJour(du, -3))} />
          <Pressable style={{ flex: 1 }} onPress={() => setDu(cleJour())} accessibilityRole="button" accessibilityLabel="Revenir à aujourd'hui">
            <T poids="gras" taille={20} style={{ textAlign: "center" }}>{moisAnnee(du)}</T>
          </Pressable>
          {du !== cleJour() && <Puce actif={false} onPress={() => setDu(cleJour())}>Auj.</Puce>}
          <BoutonIcone icone={ChevronRight} label="Jours suivants" onPress={() => setDu(decalerJour(du, 3))} />
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 16 }}>
          {donnees?.operateurs.map((o) => <Legende key={o.id} nom={o.prenom} couleur={couleurOperateur(o.id, ordre)} />)}
          {sansOperateur && <Legende nom="Sans opérateur" couleur={c.grisClair} />}
        </ScrollView>
      </View>
      {!donnees || erreur ? (
        <View style={{ padding: 20 }}><Etat erreur={erreur} vide={!donnees} reessayer={() => void recharger()} /></View>
      ) : (
        <>
          <View style={{ flexDirection: "row", paddingLeft: 50, borderBottomWidth: 1, borderColor: c.trait, paddingVertical: 8 }}>
            {donnees.jours.map((j) => {
              const { nom, numero } = morceauxJour(j);
              const actuel = j === donnees.aujourdhui;
              return (
                <View key={j} style={{ flex: 1, alignItems: "center", gap: 3 }}>
                  <T poids="demi" taille={13} couleur={actuel ? c.encre : c.gris}>{nom}</T>
                  <View style={{ width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: actuel ? c.encre : "transparent" }}>
                    <T poids="gras" taille={17} couleur={actuel ? "#fff" : c.encre}>{numero}</T>
                  </View>
                </View>
              );
            })}
          </View>
          <ScrollView contentContainerStyle={{ paddingTop: 10, paddingBottom: 90 }}>
            <View style={{ flexDirection: "row", height: (derniere - premiere) * HEURE + 10 }}>
              <View style={{ width: 50 }}>
                {heures.map((h, i) => <T key={h} taille={12} couleur={c.gris} style={{ position: "absolute", top: i * HEURE - 8, right: 8 }}>{`${String(h).padStart(2, "0")}:00`}</T>)}
              </View>
              {donnees.jours.map((j) => (
                <View key={j} style={{ flex: 1, borderLeftWidth: 1, borderColor: c.trait }}>
                  {heures.map((h, i) => <View key={h} style={{ position: "absolute", top: i * HEURE, left: 0, right: 0, height: 1, backgroundColor: c.trait }} />)}
                  {colonnes(rdvs.filter((r) => cleJour(r.dateHeure) === j)).map(({ rdv, debut, fin, colonne, sur }) => (
                    <Pressable
                      key={rdv.id}
                      onPress={() => router.push(`/direction/rdv/${rdv.id}`)}
                      accessibilityRole="button"
                      accessibilityLabel={`${heure(rdv.dateHeure)}, ${rdv.client}, ${rdv.prestation}, ${rdv.operateur?.prenom ?? "sans opérateur"}`}
                      style={{
                        position: "absolute",
                        top: ((debut - premiere * 60) / 60) * HEURE,
                        height: ((fin - debut) / 60) * HEURE - 2,
                        left: `${(colonne / sur) * 100}%`,
                        width: `${100 / sur}%`,
                        paddingHorizontal: 1,
                      }}
                    >
                      <View style={{ flex: 1, borderRadius: 8, padding: sur > 1 ? 5 : 7, overflow: "hidden", backgroundColor: couleurOperateur(rdv.operateur?.id, ordre), opacity: rdv.statut === "TERMINE" ? 0.55 : 1 }}>
                        <T poids="demi" taille={sur > 1 ? 11 : 13} couleur="#fff" numberOfLines={sur > 1 ? 1 : 2} ellipsizeMode={sur > 1 ? "clip" : "tail"} maxFontSizeMultiplier={1}>{rdv.client}</T>
                        <T taille={sur > 1 ? 11 : 12} couleur="#fff" numberOfLines={1} maxFontSizeMultiplier={1}>{heure(rdv.dateHeure)}</T>
                        {sur === 1 && <T taille={12} couleur="#fff" numberOfLines={2} maxFontSizeMultiplier={1}>{rdv.pro ? "Pro" : rdv.prestation}</T>}
                      </View>
                    </Pressable>
                  ))}
                </View>
              ))}
            </View>
          </ScrollView>
          <Touche
            vibre
            onPress={() => router.push(`/direction/nouveau?jour=${du}`)}
            accessibilityLabel="Nouveau rendez-vous"
            style={{ position: "absolute", right: 20, bottom: 20, width: 60, height: 60, borderRadius: 30, backgroundColor: c.accent, alignItems: "center", justifyContent: "center", shadowColor: "#000", shadowOpacity: 0.25, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 6 }}
          >
            <Plus color="#fff" size={28} />
          </Touche>
        </>
      )}
    </View>
  );
}

const Legende = ({ nom, couleur }: { nom: string; couleur: string }) => (
  <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
    <View style={{ width: 11, height: 11, borderRadius: 3, backgroundColor: couleur }} />
    <T poids="demi" taille={14}>{nom}</T>
  </View>
);
