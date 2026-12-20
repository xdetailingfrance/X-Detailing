import type { ReactNode } from "react";
import { Pressable, View } from "react-native";
import { duree, heure, jourCourt } from "@/lib/format";
import { c } from "@/lib/theme";
import type { LigneRdv, Statut, StatutPaiement } from "@/lib/types";
import { Pastille, T } from "@/ui/base";

type Ton = "accent" | "vert" | "jaune" | "rouge" | "gris";
export const STATUTS: Record<Statut, { libelle: string; ton: Ton }> = {
  EN_ATTENTE: { libelle: "À confirmer", ton: "jaune" },
  CONFIRME: { libelle: "Confirmée", ton: "vert" },
  EN_ROUTE: { libelle: "En route", ton: "accent" },
  ARRIVE: { libelle: "Sur place", ton: "accent" },
  CONTROLE: { libelle: "Contrôle", ton: "accent" },
  PHOTOS_AVANT: { libelle: "Photos avant", ton: "accent" },
  LAVAGE: { libelle: "En cours", ton: "accent" },
  PHOTOS_APRES: { libelle: "Photos après", ton: "accent" },
  PAIEMENT: { libelle: "Paiement", ton: "accent" },
  EN_COURS: { libelle: "En cours", ton: "accent" },
  TERMINE: { libelle: "Terminée", ton: "gris" },
  ANNULE: { libelle: "Annulée", ton: "rouge" },
};
/** Les mêmes étapes, dites à un particulier : sans le détail du métier. */
export const STATUTS_CLIENT: Record<Statut, { libelle: string; ton: Ton }> = {
  ...STATUTS,
  EN_ATTENTE: { libelle: "En attente", ton: "jaune" },
  CONFIRME: { libelle: "Confirmé", ton: "vert" },
  CONTROLE: { libelle: "Sur place", ton: "accent" },
  PHOTOS_AVANT: { libelle: "Sur place", ton: "accent" },
  PHOTOS_APRES: { libelle: "En cours", ton: "accent" },
  PAIEMENT: { libelle: "À régler", ton: "accent" },
  TERMINE: { libelle: "Terminé", ton: "gris" },
  ANNULE: { libelle: "Annulé", ton: "rouge" },
};
export const PastilleStatut = ({ statut }: { statut: Statut }) => <Pastille ton={STATUTS[statut].ton}>{STATUTS[statut].libelle}</Pastille>;

const PAIEMENTS: Record<StatutPaiement, { libelle: string; ton: Ton }> = {
  A_PAYER: { libelle: "À payer", ton: "jaune" },
  EN_RETARD: { libelle: "En retard", ton: "rouge" },
  PARTIEL: { libelle: "Partiel", ton: "jaune" },
  PAYEE: { libelle: "Payée", ton: "vert" },
};
export const PastillePaiement = ({ statut }: { statut: StatutPaiement }) => <Pastille ton={PAIEMENTS[statut].ton}>{PAIEMENTS[statut].libelle}</Pastille>;

export function LigneRendezVous({ rdv, couleur, avecJour = false, extra, droite, onPress }: {
  rdv: LigneRdv; couleur: string; avecJour?: boolean; extra?: ReactNode; droite?: ReactNode; onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [{ flexDirection: "row", gap: 14, padding: 16, alignItems: "center" }, pressed && { backgroundColor: c.surface }]}>
      <View style={{ width: avecJour ? 80 : 54 }}>
        {avecJour && <T taille={13} couleur={c.gris} numberOfLines={1}>{jourCourt(rdv.dateHeure)}</T>}
        <T poids="gras" taille={16} numberOfLines={1}>{heure(rdv.dateHeure)}</T>
        <T taille={13} couleur={c.gris}>{duree(rdv.dureeMinutes)}</T>
      </View>
      <View style={{ width: 3, alignSelf: "stretch", borderRadius: 2, backgroundColor: couleur }} />
      <View style={{ flex: 1, gap: 1 }}>
        <T poids="demi" numberOfLines={1}>{rdv.client}</T>
        <T taille={14} couleur={c.gris} numberOfLines={1}>{[rdv.prestation, rdv.vehicule].filter(Boolean).join(" · ")}</T>
        <T taille={13} couleur={c.gris} numberOfLines={1}>{[rdv.ville, rdv.operateur?.prenom].filter(Boolean).join(" · ")}</T>
        {extra}
      </View>
      {droite ?? <PastilleStatut statut={rdv.statut} />}
    </Pressable>
  );
}
