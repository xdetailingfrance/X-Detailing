import { router } from "expo-router";
import CalendarDays from "lucide-react-native/icons/calendar-days";
import List from "lucide-react-native/icons/list";
import { useEffect } from "react";
import { View } from "react-native";
import { cleJour, euros, heure, jourLong } from "@/lib/format";
import { surReception } from "@/lib/notifications";
import { useRequete } from "@/lib/requete";
import { useSession } from "@/lib/session";
import { c, rayon } from "@/lib/theme";
import type { DemandeLavage, LigneRdv } from "@/lib/types";
import { Bouton, Chiffre, EnTete, Etat, Liste, Page, Pastille, T, Titre, Vide } from "@/ui/base";
import { CarteDemande, Disponible } from "@/ui/Demandes";
import { LigneRendezVous, STATUTS } from "@/ui/rdv";
import { Cloche, ProposerNotifications } from "@/ui/Notifications";

export type Tournee = { lundi: string; aujourdhui: string; rendezVous: LigneRdv[]; demandes?: DemandeLavage[]; disponible?: boolean };

export default function Aujourdhui() {
  const { compte } = useSession();
  const { donnees, erreur, chargement, recharger } = useRequete<Tournee>("/api/operateur/tournee", true);
  // Une demande arrivée l'application ouverte s'affiche sans attendre.
  useEffect(() => surReception(() => void recharger()), [recharger]);
  const duJour = donnees?.rendezVous.filter((r) => cleJour(r.dateHeure) === donnees.aujourdhui) ?? [];
  // Un dossier commencé passe avant l'heure : c'est là que l'opérateur est.
  const prochain =
    duJour.find((r) => !["TERMINE", "CONFIRME", "EN_ATTENTE"].includes(r.statut)) ?? duJour.find((r) => r.statut !== "TERMINE");
  const ouvrir = (id: string) => router.push(`/operateur/rdv/${id}`);

  return (
    <Page
      rafraichir={() => void recharger()}
      enCours={chargement}
      entete={<EnTete surtitre={jourLong(new Date().toISOString())} titre={`Bonjour ${compte?.operateur?.prenom ?? ""}`.trim()} droite={<Cloche />} />}
    >
      <Etat erreur={erreur} vide={!donnees} reessayer={() => void recharger()} />
      <ProposerNotifications />
      {donnees && (
        <>
          {donnees.demandes?.map((d) => <CarteDemande key={d.id} demande={d} />)}
          <Disponible key={String(donnees.disponible)} depart={!!donnees.disponible} />
          <View style={{ flexDirection: "row", gap: 13 }}>
            <Chiffre icone={CalendarDays} titre="Aujourd'hui" valeur={`${duJour.length} RDV`} />
            <Chiffre icone={List} titre="Cette semaine" valeur={`${donnees.rendezVous.length} RDV`} onPress={() => router.navigate("/operateur/semaine")} />
          </View>
          {prochain && (
            <View style={{ backgroundColor: c.accent, borderRadius: rayon.photo, padding: 20, gap: 4 }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 5 }}>
                <T poids="demi" taille={14} couleur={c.surAccent}>
                  {`${prochain.statut === "CONFIRME" || prochain.statut === "EN_ATTENTE" ? "Prochain rendez-vous" : STATUTS[prochain.statut].libelle} · ${heure(prochain.dateHeure)}`}
                </T>
                <Pastille ton={prochain.pro ? "orange" : "gris"}>{prochain.pro ? "Pro" : "Particulier"}</Pastille>
              </View>
              <T poids="gras" taille={24} couleur="#fff">{prochain.client}</T>
              <T couleur={c.surAccent}>{[prochain.prestation, prochain.vehicule].filter(Boolean).join(" · ")}</T>
              <T couleur={c.surAccent}>{prochain.ville}</T>
              <View style={{ height: 1, backgroundColor: c.traitAccent, marginVertical: 10 }} />
              <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 12 }}>
                <T couleur={c.surAccent}>{prochain.pro ? "Réglé sur facture" : "Reste à encaisser sur place"}</T>
                {!prochain.pro && <T poids="gras" taille={17} couleur="#fff">{euros(prochain.aEncaisser)}</T>}
              </View>
              <Bouton genre="blanc" onPress={() => ouvrir(prochain.id)}>{prochain.statut === "CONFIRME" || prochain.statut === "EN_ATTENTE" ? "Ouvrir le rendez-vous" : "Reprendre"}</Bouton>
            </View>
          )}
          <Titre>Ma tournée</Titre>
          {duJour.length === 0 ? <Vide icone={CalendarDays} titre="Journée libre">Aucun rendez-vous prévu aujourd&apos;hui.</Vide> : (
            <Liste>
              {duJour.map((r) => (
                <LigneRendezVous
                  key={r.id}
                  rdv={{ ...r, operateur: null }}
                  couleur={r.pro ? c.orange : c.accent}
                  onPress={() => ouvrir(r.id)}
                  extra={r.aEncaisser > 0 && r.statut !== "TERMINE" ? <T poids="demi" taille={13} couleur={c.accent}>{`${euros(r.aEncaisser)} à encaisser`}</T> : null}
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
