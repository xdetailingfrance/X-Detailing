import { router } from "expo-router";
import MapPin from "lucide-react-native/icons/map-pin";
import UserRound from "lucide-react-native/icons/user-round";
import { View } from "react-native";
import { euros, moisAnnee, pluriel } from "@/lib/format";
import { useRequete } from "@/lib/requete";
import { c } from "@/lib/theme";
import { Barre, Carte, Chiffre, Etat, Info, Ligne, Liste, Page, Pastille, T, Titre, type Ton } from "@/ui/base";
import { ETAT_LICENCIE, type StatutLicencie } from "@/ui/licencie";

type Chiffres = { lavages: number; ca: number; panierMoyen: number | null; acceptation: number | null; note: number | null; attente: number; part: number };
type Secteur = Chiffres & { secteurId: string; nom: string; communes: string[]; etat: "OUVERT" | "A_FINIR" | "EN_SERVICE"; obstacles: string[]; licencie: { id: string; nom: string } | null };
type Reseau = { mois: string; maison: Chiffres; partsReseau: number; secteurs: Secteur[]; licencies: { id: string; prenom: string; nom: string; ville: string; villeSouhaitee: string | null; statut: StatutLicencie }[] };
const ETAT_SECTEUR: Record<Secteur["etat"], [string, Ton]> = { OUVERT: ["Ouvert", "accent"], A_FINIR: ["À finir", "jaune"], EN_SERVICE: ["En service", "vert"] };

export default function EcranReseau() {
  const { donnees: d, erreur, chargement, recharger } = useRequete<Reseau>("/api/reseau");
  return (
    <Page rafraichir={() => void recharger()} enCours={chargement} barre={<Barre titre="Réseau" />}>
      <Etat erreur={erreur} vide={!d} reessayer={() => void recharger()} />
      {d && (
        <>
          <T couleur={c.gris} style={{ marginLeft: 4 }}>{moisAnnee(`${d.mois}-15`)}</T>
          <View style={{ flexDirection: "row", gap: 13 }}>
            <Chiffre icone={MapPin} titre="Lavages X Detailing" valeur={euros(d.maison.ca, 0)} detail={pluriel(d.maison.lavages, "lavage")} />
            <Chiffre icone={UserRound} titre="Parts du réseau" valeur={euros(d.partsReseau, 0)} detail="à recevoir, TTC" />
          </View>
          <Titre>Secteurs</Titre>
          {d.secteurs.length === 0 && <T couleur={c.gris}>Aucun secteur. Créez-les sur le site, au back-office : la carte des communes y est plus confortable.</T>}
          {d.secteurs.map((s) => (
            <Carte key={s.secteurId} style={{ gap: 12 }} label={s.licencie ? `${s.nom}, ${s.licencie.nom}` : undefined} onPress={s.licencie ? () => router.push({ pathname: "/direction/licencie/[id]", params: { id: s.licencie!.id } }) : undefined}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 10, alignItems: "center" }}>
                <T poids="gras" taille={18} style={{ flex: 1 }}>{s.nom}</T>
                <Pastille ton={ETAT_SECTEUR[s.etat][1]}>{ETAT_SECTEUR[s.etat][0]}</Pastille>
              </View>
              <T couleur={c.gris}>{s.licencie ? `${s.licencie.nom} · ${pluriel(s.communes.length, "commune")}` : `${pluriel(s.communes.length, "commune")}, aucun licencié`}</T>
              {s.etat === "A_FINIR" && <T taille={14} couleur={c.gris}>{`Reste : ${s.obstacles.join(", ")}.`}</T>}
              {s.licencie && (
                <>
                  <Info nom="Lavages" valeur={`${s.lavages} · ${euros(s.ca, 0)}`} />
                  <Info nom="Panier moyen" valeur={s.panierMoyen === null ? "—" : euros(s.panierMoyen)} />
                  <Info nom="Acceptation" valeur={s.acceptation === null ? "—" : `${s.acceptation} %`} />
                  <Info nom="Note" valeur={s.note === null ? "—" : `${String(s.note).replace(".", ",")} / 5`} />
                  <Info nom="Part X Detailing" valeur={euros(s.part)} />
                </>
              )}
              <Info nom="E-mails en attente" valeur={String(s.attente)} />
            </Carte>
          ))}
          <Titre>Licenciés</Titre>
          {d.licencies.length === 0 ? <T couleur={c.gris}>Aucune candidature pour le moment.</T> : (
            <Liste>
              {d.licencies.map((l) => (
                <Ligne key={l.id} icone={UserRound} titre={`${l.prenom} ${l.nom}`} detail={l.villeSouhaitee ?? l.ville} onPress={() => router.push({ pathname: "/direction/licencie/[id]", params: { id: l.id } })}
                  droite={<Pastille ton={ETAT_LICENCIE[l.statut][1]}>{ETAT_LICENCIE[l.statut][0]}</Pastille>} />
              ))}
            </Liste>
          )}
        </>
      )}
    </Page>
  );
}
