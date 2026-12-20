import CalendarDays from "lucide-react-native/icons/calendar-days";
import { View } from "react-native";
import { dateCourte, euros, heure, jourLong, majuscule, morceauxJour, cleJour, pluriel } from "@/lib/format";
import { useRequete } from "@/lib/requete";
import { usePermission, useSession } from "@/lib/session";
import { c, rayon } from "@/lib/theme";
import type { Statut } from "@/lib/types";
import { EnTete, Etat, Ligne, Liste, Page, T, Titre, Vide } from "@/ui/base";
import { PastilleStatut } from "@/ui/rdv";
import { Cloche, ProposerNotifications } from "@/ui/Notifications";

type Releve = {
  raisonSociale: string;
  echeanceJours: number | null;
  prochain: { dateHeure: string; ville: string } | null;
  releve: {
    libelle: string; totalHt: number; totalTtc: number; resteDu: number;
    lignes: { rendezVousId: string; date: string; immatriculation: string; modele: string | null; prestation: string; ht: number; numeroFacture: string | null; statut: string }[];
  } | null;
};
type RdvPro = { id: string; dateHeure: string; statut: Statut; vehicule: { immatriculation: string | null; modele: string | null }; pack: { nom: string }; adresse: { ville: string } };

export default function AccueilPro() {
  // Un collaborateur réserve et suit ses passages sans voir les montants.
  return usePermission("factures") ? <ReleveDuMois /> : <Passages />;
}

function ReleveDuMois() {
  const { compte } = useSession();
  const { donnees: d, erreur, chargement, recharger } = useRequete<Releve>("/api/pro/mobile/releve", true);
  const r = d?.releve;
  return (
    <Page rafraichir={() => void recharger()} enCours={chargement} entete={<EnTete surtitre="Espace Pro" titre={compte?.entreprise?.raisonSociale ?? ""} droite={<Cloche />} />}>
      <Etat erreur={erreur} vide={!d} reessayer={() => void recharger()} />
      <ProposerNotifications />
      {d && r && (
        <>
          <View style={{ backgroundColor: c.encre, borderRadius: rayon.photo, padding: 20, gap: 4 }}>
            <T couleur={c.grisNuit}>{`Relevé de ${r.libelle.toLowerCase()} · en cours`}</T>
            <T poids="gras" taille={32} couleur="#fff">{`${euros(r.totalHt)} HT`}</T>
            <T couleur={c.grisNuit}>{`${euros(r.totalTtc)} TTC · ${pluriel(r.lignes.length, "véhicule")}`}</T>
            <View style={{ height: 1, backgroundColor: c.traitNuit, marginVertical: 10 }} />
            <T couleur="#fff">{`Chaque prestation est facturée une fois terminée${d.echeanceJours ? `, à régler sous ${d.echeanceJours} jours` : ""}.`}</T>
          </View>
          <Titre>Passages du mois</Titre>
          {r.lignes.length === 0 ? <Vide>Aucun passage ce mois-ci.</Vide> : (
            <Liste>
              {r.lignes.map((l) => {
                const { nom, numero } = morceauxJour(cleJour(l.date));
                return (
                  <View key={l.rendezVousId} style={{ flexDirection: "row", alignItems: "center", gap: 14, padding: 15 }}>
                    <View style={{ width: 38 }}><T taille={13} couleur={c.gris}>{nom}</T><T poids="gras" taille={18}>{numero}</T></View>
                    <View style={{ flex: 1 }}>
                      <T poids="demi">{[l.immatriculation, l.modele].filter(Boolean).join(" · ") || "Véhicule"}</T>
                      <T taille={14} couleur={c.gris}>{l.prestation}</T>
                      <T taille={14} poids="demi" couleur={c.encre}>{l.numeroFacture ? `${l.numeroFacture} · ${l.statut}` : l.statut}</T>
                    </View>
                    <T poids="gras">{euros(l.ht)}</T>
                  </View>
                );
              })}
            </Liste>
          )}
          {d.prochain && <Liste>{[<Ligne key="p" icone={CalendarDays} titre="Prochain passage" detail={`${jourLong(d.prochain.dateHeure)} · ${heure(d.prochain.dateHeure)} · ${d.prochain.ville}`} />]}</Liste>}
        </>
      )}
    </Page>
  );
}

function Passages() {
  const { compte } = useSession();
  const { donnees, erreur, chargement, recharger } = useRequete<RdvPro[]>("/api/pro/reservations");
  return (
    <Page rafraichir={() => void recharger()} enCours={chargement} entete={<EnTete surtitre="Espace Pro" titre={compte?.entreprise?.raisonSociale ?? ""} droite={<Cloche />} />}>
      <Etat erreur={erreur} vide={!donnees} reessayer={() => void recharger()} />
      <ProposerNotifications />
      {donnees && <Titre>Passages</Titre>}
      {donnees?.length === 0 && <Vide>Aucun passage pour le moment.</Vide>}
      {!!donnees?.length && (
        <Liste>
          {donnees.slice(0, 50).map((r) => (
            <Ligne key={r.id} titre={[r.vehicule.immatriculation, r.vehicule.modele].filter(Boolean).join(" · ") || "Véhicule"} detail={`${majuscule(dateCourte(r.dateHeure))} à ${heure(r.dateHeure)} · ${r.pack.nom}`} droite={<PastilleStatut statut={r.statut} />} />
          ))}
        </Liste>
      )}
    </Page>
  );
}
