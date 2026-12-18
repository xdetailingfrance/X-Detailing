import { router } from "expo-router";
import CalendarDays from "lucide-react-native/icons/calendar-days";
import List from "lucide-react-native/icons/list";
import { View } from "react-native";
import { cleJour, euros, heure, jourLong } from "@/lib/format";
import { useRequete } from "@/lib/requete";
import { useSession } from "@/lib/session";
import { c } from "@/lib/theme";
import type { LigneRdv } from "@/lib/types";
import { Bouton, Chiffre, EnTete, Etat, Liste, Page, Pastille, T, Titre, Vide } from "@/ui/base";
import { LigneRendezVous, STATUTS } from "@/ui/rdv";

export type Tournee = { lundi: string; aujourdhui: string; rendezVous: LigneRdv[] };

export default function Aujourdhui() {
  const { compte } = useSession();
  const { donnees, erreur, chargement, recharger } = useRequete<Tournee>("/api/operateur/tournee");
  const duJour = donnees?.rendezVous.filter((r) => cleJour(r.dateHeure) === donnees.aujourdhui) ?? [];
  // Un dossier commencé passe avant l'heure : c'est là que l'opérateur est.
  const prochain =
    duJour.find((r) => !["TERMINE", "CONFIRME", "EN_ATTENTE"].includes(r.statut)) ?? duJour.find((r) => r.statut !== "TERMINE");
  const ouvrir = (id: string) => router.push(`/operateur/rdv/${id}`);

  return (
    <Page
      rafraichir={() => void recharger()}
      enCours={chargement}
      entete={<EnTete surtitre={jourLong(new Date().toISOString())} titre={`Bonjour ${compte?.operateur?.prenom ?? ""}`.trim()} />}
    >
      <Etat erreur={erreur} vide={!donnees} reessayer={() => void recharger()} />
      {donnees && (
        <>
          <View style={{ flexDirection: "row", gap: 13 }}>
            <Chiffre icone={CalendarDays} titre="Aujourd'hui" valeur={`${duJour.length} RDV`} />
            <Chiffre icone={List} titre="Cette semaine" valeur={`${donnees.rendezVous.length} RDV`} onPress={() => router.navigate("/operateur/semaine")} />
          </View>
          {prochain && (
            <View style={{ backgroundColor: c.nuit, borderRadius: 24, padding: 19, gap: 5 }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 5 }}>
                <T poids="gras" taille={13} couleur={c.lavande} style={{ letterSpacing: 1 }}>
                  {`${prochain.statut === "CONFIRME" || prochain.statut === "EN_ATTENTE" ? "PROCHAIN RDV" : STATUTS[prochain.statut].libelle.toUpperCase()} · ${heure(prochain.dateHeure)}`}
                </T>
                <Pastille ton={prochain.pro ? "orange" : "violet"}>{prochain.pro ? "Pro" : "Particulier"}</Pastille>
              </View>
              <T poids="gras" taille={23} couleur="#fff">{prochain.client}</T>
              <T couleur="#CBD5E1">{[prochain.prestation, prochain.vehicule].filter(Boolean).join(" · ")}</T>
              <T couleur="#CBD5E1">{prochain.ville}</T>
              <View style={{ height: 1, backgroundColor: "#2A2436", marginVertical: 10 }} />
              <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 12 }}>
                <T couleur="#CBD5E1">{prochain.pro ? "Réglé sur facture" : "Reste à encaisser sur place"}</T>
                {!prochain.pro && <T poids="gras" taille={17} couleur="#fff">{euros(prochain.aEncaisser)}</T>}
              </View>
              <Bouton onPress={() => ouvrir(prochain.id)}>{prochain.statut === "CONFIRME" || prochain.statut === "EN_ATTENTE" ? "Ouvrir le rendez-vous" : "Reprendre"}</Bouton>
            </View>
          )}
          <Titre>Ma tournée</Titre>
          {duJour.length === 0 ? <Vide>Aucun rendez-vous aujourd&apos;hui.</Vide> : (
            <Liste>
              {duJour.map((r) => (
                <LigneRendezVous
                  key={r.id}
                  rdv={{ ...r, operateur: null }}
                  couleur={r.pro ? c.orange : c.violet}
                  onPress={() => ouvrir(r.id)}
                  extra={r.aEncaisser > 0 && r.statut !== "TERMINE" ? <T poids="demi" taille={13} couleur={c.violet}>{`${euros(r.aEncaisser)} à encaisser`}</T> : null}
                />
              ))}
            </Liste>
          )}
          {duJour.length > 0 && <T taille={13} couleur={c.gris} style={{ textAlign: "center" }}>{`Terminé : ${duJour.filter((r) => r.statut === "TERMINE").length} sur ${duJour.length}`}</T>}
        </>
      )}
    </Page>
  );
}
