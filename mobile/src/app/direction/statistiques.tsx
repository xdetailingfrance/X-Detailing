import Banknote from "lucide-react-native/icons/banknote";
import CalendarDays from "lucide-react-native/icons/calendar-days";
import ChartColumn from "lucide-react-native/icons/chart-column";
import ShoppingCart from "lucide-react-native/icons/shopping-cart";
import { useState } from "react";
import { View } from "react-native";
import { euros, majuscule, pluriel } from "@/lib/format";
import { useRequete } from "@/lib/requete";
import { c } from "@/lib/theme";
import { Barre, Carte, Chiffre, Choix, Etat, Info, Page, T } from "@/ui/base";

type Periode = "jour" | "semaine" | "mois" | "annee";
type Stats = {
  libelle: string; caReserve: number; caRealise: number; acomptesStripe: number; carteDeclaree: number; especesDeclarees: number;
  resteARecevoir: number; nbReservations: number; nbTermines: number; panierMoyen: number | null;
  reseau?: { parts: number; caLicencies: number; lavages: number };
  serie: { libelle: string; reserve: number; realise: number }[];
};
const TITRE_SERIE = { jour: "par semaine", semaine: "par semaine", mois: "par mois", annee: "par an" };

export default function Statistiques() {
  const [periode, setPeriode] = useState<Periode>("mois");
  const { donnees: d, erreur, chargement, recharger } = useRequete<Stats>(`/api/direction/statistiques?periode=${periode}`);
  return (
    <Page rafraichir={() => void recharger()} enCours={chargement} barre={<Barre titre="Statistiques" />}>
      <Choix valeur={periode} onChange={setPeriode} options={[{ valeur: "jour", libelle: "Jour" }, { valeur: "semaine", libelle: "Semaine" }, { valeur: "mois", libelle: "Mois" }, { valeur: "annee", libelle: "Année" }]} />
      <Etat erreur={erreur} vide={!d} reessayer={() => void recharger()} />
      {d && (
        <>
          <T couleur={c.gris} style={{ marginLeft: 4 }}>{majuscule(d.libelle)}</T>
          <View style={{ flexDirection: "row", gap: 13 }}>
            <Chiffre icone={ChartColumn} titre="CA réalisé" valeur={euros(d.caRealise, 0)} detail={`${pluriel(d.nbTermines, "prestation")}`} />
            <Chiffre icone={Banknote} titre="Encaissé" valeur={euros(d.acomptesStripe + d.carteDeclaree + d.especesDeclarees, 0)} detail="particuliers" />
          </View>
          <View style={{ flexDirection: "row", gap: 13 }}>
            <Chiffre icone={CalendarDays} titre="Rendez-vous" valeur={String(d.nbReservations)} detail={`${euros(d.caReserve, 0)} à réaliser`} />
            <Chiffre icone={ShoppingCart} titre="Panier moyen" valeur={d.panierMoyen == null ? "—" : euros(d.panierMoyen, 0)} detail="par réservation" />
          </View>
          {Boolean(d.reseau?.lavages) && (
            <Carte style={{ gap: 10 }}>
              <T poids="gras" taille={18}>Réseau</T>
              <Info nom="Commissions, TTC" valeur={euros(d.reseau!.parts)} />
              <Info nom="Lavages des licenciés" valeur={`${d.reseau!.lavages} · ${euros(d.reseau!.caLicencies, 0)}`} />
            </Carte>
          )}
          <Graphique serie={d.serie} titre={TITRE_SERIE[periode]} />
          <Carte style={{ gap: 10 }}>
            <Info nom="Acomptes validés par Stripe" valeur={euros(d.acomptesStripe)} />
            <Info nom="Carte, déclaré sur place" valeur={euros(d.carteDeclaree)} />
            <Info nom="Espèces, déclaré sur place" valeur={euros(d.especesDeclarees)} />
            <Info nom="Reste à recevoir" valeur={euros(d.resteARecevoir)} />
          </Carte>
        </>
      )}
    </Page>
  );
}

/** Réalisé en plein, reste à réaliser au-dessus : la barre vaut le total. */
function Graphique({ serie, titre }: { serie: Stats["serie"]; titre: string }) {
  const max = Math.max(1, ...serie.map((p) => p.reserve));
  const H = 150;
  return (
    <Carte style={{ gap: 14 }}>
      <T poids="gras" taille={18}>{`Chiffre d'affaires ${titre}`}</T>
      <View style={{ flexDirection: "row", gap: 16 }}>
        {([["Réalisé", c.accent], ["À réaliser", c.accentClair]] as const).map(([nom, couleur]) => (
          <View key={nom} style={{ flexDirection: "row", gap: 6, alignItems: "center" }}>
            <View style={{ width: 11, height: 11, borderRadius: 6, backgroundColor: couleur }} />
            <T poids="demi" taille={13}>{nom}</T>
          </View>
        ))}
      </View>
      <View style={{ flexDirection: "row", gap: 8, alignItems: "flex-end" }}>
        {serie.map((p) => {
          const realise = Math.min(p.realise, p.reserve);
          return (
            <View key={p.libelle} style={{ flex: 1, alignItems: "center", gap: 5 }} accessible accessibilityLabel={`${p.libelle} : ${euros(p.realise, 0)} réalisés sur ${euros(p.reserve, 0)}`}>
              <T taille={10.5} couleur={c.gris} numberOfLines={1}>{p.reserve ? euros(p.reserve, 0) : ""}</T>
              <View style={{ width: "100%", borderTopLeftRadius: 6, borderTopRightRadius: 6, overflow: "hidden" }}>
                <View style={{ height: ((p.reserve - realise) / max) * H, backgroundColor: c.accentClair }} />
                <View style={{ height: Math.max((realise / max) * H, 2), backgroundColor: c.accent }} />
              </View>
              <T taille={11} couleur={c.gris} numberOfLines={1}>{p.libelle}</T>
            </View>
          );
        })}
      </View>
    </Carte>
  );
}
