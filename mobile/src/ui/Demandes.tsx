import { router } from "expo-router";
import { useEffect, useState } from "react";
import { AppState, Switch, View } from "react-native";
import { avertir } from "@/lib/actions";
import { seDeclarer, seRetirer } from "@/lib/disponibilite";
import { duree, heure, jourLong } from "@/lib/format";
import { c, rayon } from "@/lib/theme";
import type { DemandeLavage } from "@/lib/types";
import { Bouton, T } from "@/ui/base";

const RELANCE = 10 * 60000;

/** « Je suis disponible » : c'est l'opérateur qui décide d'apparaître. */
export function Disponible({ depart }: { depart: boolean }) {
  const [oui, setOui] = useState(depart);
  const [enCours, setEnCours] = useState(false);
  useEffect(() => {
    if (!oui) return;
    const rafraichir = () => void seDeclarer().catch(() => {});
    const ecoute = AppState.addEventListener("change", (e) => e === "active" && rafraichir());
    const minuterie = setInterval(rafraichir, RELANCE);
    return () => {
      ecoute.remove();
      clearInterval(minuterie);
    };
  }, [oui]);
  const basculer = async (v: boolean) => {
    if (enCours) return;
    setEnCours(true);
    setOui(v);
    try {
      const souci = v ? await seDeclarer() : (await seRetirer(), null);
      if (souci) throw new Error(souci);
    } catch (e) {
      setOui(!v);
      avertir(v ? "Vous n'êtes pas affiché disponible" : "Toujours affiché disponible", e instanceof Error ? e.message : "Réessayez.");
    } finally {
      setEnCours(false);
    }
  };
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 14, backgroundColor: oui ? c.vertPale : c.surface, borderRadius: rayon.photo, padding: 16 }}>
      <View style={{ flex: 1, gap: 2 }}>
        <T poids="demi" taille={17}>{oui ? "Vous êtes disponible" : "Se dire disponible"}</T>
        <T taille={14} couleur={c.gris}>{oui ? "Les clients voient un camion dans votre secteur, à un kilomètre près. Jamais votre nom." : "Les clients verront qu'un camion est prêt. Les demandes arrivent dans tous les cas."}</T>
      </View>
      <Switch accessibilityLabel="Disponible" value={oui} disabled={enCours} onValueChange={(v) => void basculer(v)} trackColor={{ true: c.accent, false: c.inactif }} />
    </View>
  );
}

/** Un lavage à prendre : la ville, l'heure, et un seul geste pour l'ouvrir. */
export function CarteDemande({ demande: d }: { demande: DemandeLavage }) {
  return (
    <View style={{ backgroundColor: c.accent, borderRadius: rayon.photo, padding: 20, gap: 4 }}>
      <T poids="demi" taille={14} couleur={c.surAccent}>Nouvelle demande</T>
      <T poids="gras" taille={24} couleur="#fff">{`Lavage à ${d.ville}`}</T>
      <T couleur={c.surAccent}>{`${jourLong(d.dateHeure)}, ${heure(d.dateHeure)}`}</T>
      <T couleur={c.surAccent}>{`${d.prestation} · ${duree(d.dureeMinutes)}`}</T>
      <Bouton genre="blanc" style={{ marginTop: 14 }} onPress={() => router.push(`/operateur/demande/${d.id}`)}>Voir la demande</Bouton>
    </View>
  );
}
