import { Image } from "expo-image";
import { router } from "expo-router";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import { View } from "react-native";
import { dateCourte, euros, heure, jourCourt, majuscule } from "@/lib/format";
import { c, rayon } from "@/lib/theme";
import type { Lavage } from "@/lib/types";
import { Pastille, T, Touche } from "@/ui/base";
import { photoFormule } from "@/ui/photos-maison";
import { STATUTS_CLIENT } from "@/ui/rdv";

export const PastilleLavage = ({ lavage }: { lavage: Pick<Lavage, "statut" | "acompteAPayer" | "reponseAvant"> }) =>
  lavage.acompteAPayer ? (
    <Pastille ton="orange">Acompte à bloquer</Pastille>
  ) : lavage.reponseAvant ? (
    <Pastille ton="jaune">On cherche votre laveur</Pastille>
  ) : (
    <Pastille ton={STATUTS_CLIENT[lavage.statut].ton}>{STATUTS_CLIENT[lavage.statut].libelle}</Pastille>
  );

/** Un lavage commencé s'ouvre sur le direct. */
export const enDirect = (l: Lavage) => !["EN_ATTENTE", "CONFIRME", "TERMINE", "ANNULE"].includes(l.statut);
export const ouvrirLavage = (l: Lavage) => router.push(`/client/${enDirect(l) ? "suivi" : "lavage"}/${l.id}`);

/** Une réservation déjà remplie : il ne reste que le jour à choisir. */
export const refaireLavage = (l: Lavage, adresse?: string) =>
  router.push(`/client/reserver?${new URLSearchParams({ pack: l.packId, categorie: l.categorie, vehicule: l.vehicule ?? "", ...(adresse ? { adresse } : {}) })}`);

export function LigneLavage({ lavage: l }: { lavage: Lavage }) {
  return (
    <Touche onPress={() => ouvrirLavage(l)} accessibilityLabel={`${l.prestation}, ${dateCourte(l.dateHeure)}`} style={{ flexDirection: "row", alignItems: "center", gap: 16, padding: 16 }}>
      <Image {...photoFormule(l.prestation)} style={{ width: 72, height: 72, borderRadius: rayon.surface, backgroundColor: c.surface }} contentFit="cover" />
      <View style={{ flex: 1, gap: 2 }}>
        <T poids="demi" taille={17} numberOfLines={1}>{l.prestation.trim()}</T>
        <T couleur={c.gris} taille={15}>{`${majuscule(jourCourt(l.dateHeure))} · ${heure(l.dateHeure)}`}</T>
        <T couleur={c.gris} taille={15} numberOfLines={1}>{[euros(l.prixTotal), l.vehicule].filter(Boolean).join(" · ")}</T>
        {l.statut !== "TERMINE" && <View style={{ marginTop: 6 }}><PastilleLavage lavage={l} /></View>}
      </View>
      <ChevronRight color={c.encre} size={18} />
    </Touche>
  );
}
