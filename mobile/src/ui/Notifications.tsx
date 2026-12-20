import { router } from "expo-router";
import Bell from "lucide-react-native/icons/bell";
import { useCallback, useEffect, useState } from "react";
import { AppState, Switch, View } from "react-native";
import { activerNotifications, couperNotifications, etatNotifications, inscrireAppareil, poserPastille, surOuverture, surReception, type EtatNotifications } from "@/lib/notifications";
import { ecranDuLien } from "@/lib/liens";
import { useRequete } from "@/lib/requete";
import { useSession } from "@/lib/session";
import { c, rayon } from "@/lib/theme";
import type { Compte } from "@/lib/types";
import { Bouton, BoutonIcone, Ligne, T } from "@/ui/base";
import { useTeinte } from "@/ui/teinte";

export type Notification = { id: string; type: string; titre: string; corps: string | null; lien: string | null; lu: boolean; createdAt: string };
export type ListeNotifications = { nonLues: number; notifications: Notification[] };
export const useNotifications = () => {
  const { compte } = useSession();
  const requete = useRequete<ListeNotifications>(compte ? "/api/auth/notifications" : null, true);
  const { recharger } = requete;
  useEffect(() => surReception(() => void recharger()), [recharger]);
  return requete;
};

/** L'autorisation peut changer dans les réglages du téléphone : relue à chaque retour. */
function useEtat() {
  const [etat, setEtat] = useState<EtatNotifications | null>(null);
  useEffect(() => {
    const lire = () => void etatNotifications().then(setEtat, () => {});
    lire();
    const ecoute = AppState.addEventListener("change", (e) => e === "active" && lire());
    return () => ecoute.remove();
  }, []);
  const basculer = useCallback(async (actives: boolean) => setEtat(await (actives ? activerNotifications() : couperNotifications())), []);
  return { etat, basculer };
}

/** Relie le téléphone au compte, et ouvre le bon écran quand on touche une notification. */
export function BrancherNotifications({ compte }: { compte: Compte }) {
  useEffect(() => {
    void inscrireAppareil();
  }, [compte.email]);
  useEffect(() => surOuverture((lien) => {
    const ecran = ecranDuLien(lien, compte);
    if (ecran) router.push(ecran);
  }), [compte]);
  return null;
}

export function Cloche() {
  const { compte } = useSession();
  const { donnees } = useNotifications();
  const n = donnees?.nonLues ?? 0;
  useEffect(() => {
    if (donnees) poserPastille(donnees.nonLues);
  }, [donnees]);
  if (!compte) return null;
  return (
    <View>
      <BoutonIcone icone={Bell} label={n > 0 ? `Notifications, ${n} non lues` : "Notifications"} onPress={() => router.push("/notifications")} />
      {n > 0 && (
        <View pointerEvents="none" style={{ position: "absolute", top: -2, right: -2, minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5, backgroundColor: c.accent, borderWidth: 2, borderColor: c.fond, alignItems: "center", justifyContent: "center" }}>
          <T poids="gras" taille={11} couleur="#fff" maxFontSizeMultiplier={1} style={{ lineHeight: 15 }}>{n > 9 ? "9+" : String(n)}</T>
        </View>
      )}
    </View>
  );
}

const UTILITE = (compte: Compte) =>
  compte.role === "CLIENT"
    ? "Votre opérateur prend la route, il arrive, la voiture est prête : on vous le dit."
    : compte.role.startsWith("PRO_")
      ? "Le camion part, la prestation commence, la facture est prête : on vous le dit."
      : compte.role === "OPERATEUR"
        ? "Un rendez-vous vous est confié, déplacé ou annulé : vous le savez tout de suite."
        : "Une réservation tombe, un devis est accepté : vous le savez tout de suite.";

/** Proposée là où elle a du sens, jamais au lancement, et seulement tant que le téléphone n'a pas demandé. */
export function ProposerNotifications() {
  const { compte } = useSession();
  const { etat, basculer } = useEtat();
  const teinte = useTeinte();
  if (!compte || etat !== "a-demander") return null;
  return (
    <View style={{ backgroundColor: c.surface, borderRadius: rayon.photo, padding: 20, gap: 16 }}>
      <View style={{ flexDirection: "row", gap: 14 }}>
        <Bell color={teinte} size={24} />
        <View style={{ flex: 1, gap: 3 }}>
          <T poids="demi" taille={17}>Restez au courant</T>
          <T taille={15} couleur={c.gris}>{UTILITE(compte)}</T>
        </View>
      </View>
      <Bouton genre="blanc" onPress={() => void basculer(true)}>Activer les notifications</Bouton>
    </View>
  );
}

export function LigneNotifications() {
  const { etat, basculer } = useEtat();
  const actives = etat === "actives";
  return (
    <Ligne
      icone={Bell}
      titre="Notifications"
      detail={etat === "refusees" ? "Bloquées dans les réglages du téléphone" : actives ? "Activées sur ce téléphone" : "Désactivées sur ce téléphone"}
      onPress={etat === "refusees" ? () => void basculer(true) : undefined}
      droite={etat === "refusees" ? undefined : <Switch value={actives} disabled={!etat} onValueChange={(v) => void basculer(v)} trackColor={{ true: c.accent, false: c.surfaceForte }} thumbColor="#fff" accessibilityLabel="Notifications" />}
    />
  );
}
