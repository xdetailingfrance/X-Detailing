import { router } from "expo-router";
import { View } from "react-native";
import { dateCourte, euros } from "@/lib/format";
import { c } from "@/lib/theme";
import type { Lavage } from "@/lib/types";
import { Carte, Pastille, T } from "@/ui/base";
import { STATUTS_CLIENT } from "@/ui/rdv";

export const PastilleLavage = ({ lavage }: { lavage: Pick<Lavage, "statut" | "acompteAPayer"> }) =>
  lavage.acompteAPayer ? (
    <Pastille ton="orange">Acompte à payer</Pastille>
  ) : (
    <Pastille ton={STATUTS_CLIENT[lavage.statut].ton}>{STATUTS_CLIENT[lavage.statut].libelle}</Pastille>
  );

/** Un lavage commencé s'ouvre sur le direct. */
export const enDirect = (l: Lavage) => !["EN_ATTENTE", "CONFIRME", "TERMINE", "ANNULE"].includes(l.statut);
export const ouvrirLavage = (l: Lavage) => router.push(`/client/${enDirect(l) ? "suivi" : "lavage"}/${l.id}`);

export function CarteLavage({ lavage: l }: { lavage: Lavage }) {
  return (
    <Carte onPress={() => ouvrirLavage(l)} label={`${l.prestation}, ${dateCourte(l.dateHeure)}`} style={{ gap: 4 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
        <T couleur={c.gris} taille={13.5}>{dateCourte(l.dateHeure)}</T>
        <PastilleLavage lavage={l} />
      </View>
      <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 10 }}>
        <T poids="gras" taille={17} style={{ flexShrink: 1 }}>{l.prestation}</T>
        <T poids="gras" taille={17}>{euros(l.prixTotal)}</T>
      </View>
      <T couleur={c.gris} taille={14}>{[l.vehicule, l.ville].filter(Boolean).join(" · ")}</T>
    </Carte>
  );
}
