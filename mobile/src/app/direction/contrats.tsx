import { View } from "react-native";
import { euros, jourCourt, pluriel } from "@/lib/format";
import { useRequete } from "@/lib/requete";
import { c } from "@/lib/theme";
import { Barre, Carte, Etat, Page, Pastille, T, Vide } from "@/ui/base";

type Reponse = {
  totaux: { vehicules: number; ht: number; ttc: number; resteDu: number; enRetard: number; actifs: number; enAttente: number };
  entreprises: {
    id: string; nom: string; demo: boolean; statut: "EN_ATTENTE" | "ACTIVE" | "SUSPENDUE"; nbRdv: number; prochain: string | null;
    contrat: { statut: string; dureeMois: number | null; exclusivite: boolean; volumeMensuel: number | null; joursAvantFin: number | null } | null;
  }[];
};
const STATUTS_CONTRAT: Record<string, string> = { BROUILLON: "Brouillon", EN_TEST: "En test", ENVOYE: "À signer", ACTIF: "Actif", SUSPENDU: "Suspendu", TERMINE: "Terminé" };
const dureeContrat = (m: number | null) => (m == null ? "Libre" : m % 12 === 0 ? pluriel(m / 12, "an") : `${m} mois`);

export default function Contrats() {
  const { donnees: d, erreur, chargement, recharger } = useRequete<Reponse>("/api/direction/contrats");
  return (
    <Page rafraichir={() => void recharger()} enCours={chargement} entete={<Barre titre="Contrats pro" />}>
      <Etat erreur={erreur} vide={!d} reessayer={() => void recharger()} />
      {d && (
        <>
          <View style={{ backgroundColor: c.violet, borderRadius: 24, padding: 20, gap: 4 }}>
            <T couleur="#E9DDFD">Prestations pro du mois</T>
            <T poids="tresGras" taille={32} couleur="#fff">{`${euros(d.totaux.ht)} HT`}</T>
            <View style={{ height: 1, backgroundColor: "#8B5CF6", marginVertical: 10 }} />
            <View style={{ flexDirection: "row" }}>
              {[["Sociétés", String(d.totaux.actifs)], ["Véhicules", String(d.totaux.vehicules)], ["Reste dû TTC", euros(d.totaux.resteDu, 0)]].map(([nom, v]) => (
                <View key={nom} style={{ flex: 1 }}><T taille={13} couleur="#E9DDFD">{nom}</T><T poids="gras" taille={18} couleur="#fff">{v}</T></View>
              ))}
            </View>
          </View>
          {d.entreprises.length === 0 && <Vide>Aucune société pour le moment.</Vide>}
          {d.entreprises.map((e) => {
            const bientot = e.contrat?.joursAvantFin != null && e.contrat.joursAvantFin <= 60 && e.contrat.statut === "ACTIF";
            return (
              <Carte key={e.id} style={{ gap: 12 }}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 10 }}>
                  <View style={{ flex: 1 }}>
                    <T poids="gras" taille={17}>{e.nom}</T>
                    <T taille={13.5} couleur={c.gris}>{`${pluriel(e.nbRdv, "passage")}${e.demo ? " · démonstration" : ""}`}</T>
                  </View>
                  {e.statut !== "ACTIVE" ? <Pastille ton="jaune">{e.statut === "EN_ATTENTE" ? "Demande" : "Suspendue"}</Pastille>
                    : bientot ? <Pastille ton="jaune">À renouveler</Pastille>
                    : e.contrat?.exclusivite ? <Pastille>Exclusivité</Pastille>
                    : <Pastille ton={e.contrat ? "vert" : "gris"}>{e.contrat ? (STATUTS_CONTRAT[e.contrat.statut] ?? e.contrat.statut) : "Sans contrat"}</Pastille>}
                </View>
                <View style={{ flexDirection: "row" }}>
                  {[["Durée", e.contrat ? dureeContrat(e.contrat.dureeMois) : "—"], ["Volume / mois", e.contrat?.volumeMensuel ? String(e.contrat.volumeMensuel) : "—"], ["Prochain passage", e.prochain ? jourCourt(e.prochain) : "—"]].map(([nom, v]) => (
                    <View key={nom} style={{ flex: 1 }}><T taille={12.5} couleur={c.gris}>{nom}</T><T poids="gras" taille={14.5}>{v}</T></View>
                  ))}
                </View>
              </Carte>
            );
          })}
        </>
      )}
    </Page>
  );
}
