import { router } from "expo-router";
import Calendar from "lucide-react-native/icons/calendar";
import { useRequete } from "@/lib/requete";
import { useSession } from "@/lib/session";
import type { AccueilClient } from "@/lib/types";
import { Bouton, Etat, Liste, Page, Titre, Vide } from "@/ui/base";
import { TitrePage } from "@/ui/client";
import { Invite } from "@/ui/Invite";
import { LigneLavage } from "@/ui/Lavages";

export default function Reservations() {
  const { compte } = useSession();
  const { donnees: d, erreur, chargement, recharger } = useRequete<AccueilClient>(compte ? "/api/client/accueil" : null, true);
  if (!compte) return <Invite titre="Réservations" texte="Connectez-vous pour retrouver vos lavages, leurs photos et leurs factures." />;
  return (
    <Page rafraichir={() => void recharger()} enCours={chargement} entete={<TitrePage>Réservations</TitrePage>}>
      <Etat erreur={erreur} vide={!d} reessayer={() => void recharger()} />
      {d && (
        <>
          {d.aVenir.length + d.historique.length === 0 && <Vide icone={Calendar} titre="Aucun lavage pour l'instant">Votre prochain lavage, ses photos et sa facture s&apos;afficheront ici.</Vide>}
          {d.aVenir.length > 0 && <Titre>À venir</Titre>}
          {d.aVenir.length > 0 && <Liste>{d.aVenir.map((l) => <LigneLavage key={l.id} lavage={l} />)}</Liste>}
          <Bouton genre={d.aVenir.length > 0 ? "pale" : "plein"} onPress={() => router.push("/client/reserver")}>Réserver un lavage</Bouton>
          {d.historique.length > 0 && <Titre>Passées</Titre>}
          {d.historique.length > 0 && <Liste>{d.historique.map((l) => <LigneLavage key={l.id} lavage={l} />)}</Liste>}
        </>
      )}
    </Page>
  );
}
