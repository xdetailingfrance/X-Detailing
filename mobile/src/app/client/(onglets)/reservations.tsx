import { router } from "expo-router";
import { useRequete } from "@/lib/requete";
import { useSession } from "@/lib/session";
import type { AccueilClient } from "@/lib/types";
import { Bouton, Etat, Page, Titre, Vide } from "@/ui/base";
import { TitrePage } from "@/ui/client";
import { Invite } from "@/ui/Invite";
import { CarteLavage } from "@/ui/Lavages";

export default function Reservations() {
  const { compte } = useSession();
  const { donnees: d, erreur, chargement, recharger } = useRequete<AccueilClient>(compte ? "/api/client/accueil" : null);
  if (!compte) return <Invite titre="Réservations" texte="Connectez-vous pour retrouver vos lavages, leurs photos et leurs factures." />;
  return (
    <Page rafraichir={() => void recharger()} enCours={chargement} entete={<TitrePage>Réservations</TitrePage>}>
      <Etat erreur={erreur} vide={!d} reessayer={() => void recharger()} />
      {d && (
        <>
          <Titre>À venir</Titre>
          {d.aVenir.length === 0 && <Vide>Aucun lavage prévu pour le moment.</Vide>}
          {d.aVenir.map((l) => <CarteLavage key={l.id} lavage={l} />)}
          <Bouton genre="pale" onPress={() => router.push("/client/reserver")}>Réserver un lavage</Bouton>
          <Titre>Passées</Titre>
          {d.historique.length === 0 && <Vide>Vos lavages terminés apparaîtront ici, avec leurs photos et leurs factures.</Vide>}
          {d.historique.map((l) => <CarteLavage key={l.id} lavage={l} />)}
        </>
      )}
    </Page>
  );
}
