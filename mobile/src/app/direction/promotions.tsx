import { router } from "expo-router";
import { useState } from "react";
import { Switch, View } from "react-native";
import { avertir, confirmer } from "@/lib/actions";
import { api } from "@/lib/api";
import { euros, jourMois } from "@/lib/format";
import { useRequete } from "@/lib/requete";
import { c } from "@/lib/theme";
import { Barre, Carte, Etat, Page, Pastille, T, Vide } from "@/ui/base";
import { Ajouter } from "@/ui/formulaire";

type Promotion = { id: string; nom: string; mention: string | null; type: "POURCENT" | "MONTANT"; valeur: number; debut: string | null; fin: string | null; actif: boolean; pack: string | null };

export default function Promotions() {
  const { donnees, erreur, chargement, recharger } = useRequete<{ promotions: Promotion[] }>("/api/direction/promotions");
  const [enCours, setEnCours] = useState<string | null>(null);
  const basculer = async (p: Promotion) => {
    const message = p.actif ? "Les prix du site reviennent au tarif normal aussitôt." : "Les prix du site changent aussitôt.";
    if (!(await confirmer(`${p.actif ? "Suspendre" : "Activer"} « ${p.nom} » ?`, message, p.actif ? "Suspendre" : "Activer"))) return;
    setEnCours(p.id);
    try {
      await api(`/api/promotions/${p.id}`, { methode: "PATCH", corps: { actif: !p.actif } });
    } catch (e) {
      avertir("Promotion inchangée", e instanceof Error ? e.message : undefined);
    }
    await recharger();
    setEnCours(null);
  };
  const etat = (p: Promotion): [string, "vert" | "gris" | "jaune"] => {
    const maintenant = new Date().toISOString();
    if (!p.actif) return ["Suspendue", "gris"];
    if (p.fin && p.fin < maintenant) return ["Terminée", "gris"];
    return p.debut && p.debut > maintenant ? ["Programmée", "jaune"] : ["En cours", "vert"];
  };
  return (
    <Page rafraichir={() => void recharger()} enCours={chargement} barre={<Barre titre="Promotions" droite={<Ajouter label="Nouvelle promotion" onPress={() => router.push("/direction/nouvelle-promotion")} />} />}>
      <Etat erreur={erreur} vide={!donnees} reessayer={() => void recharger()} />
      {donnees?.promotions.length === 0 && <Vide>Aucune promotion. Touchez + pour en lancer une.</Vide>}
      {donnees?.promotions.map((p) => (
        <Carte key={p.id} style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
          <View style={{ flex: 1, gap: 4 }}>
            <Pastille ton={etat(p)[1]}>{etat(p)[0]}</Pastille>
            <T poids="gras" taille={17}>{p.nom}</T>
            <T>{`−${p.type === "POURCENT" ? `${String(p.valeur).replace(".", ",")} %` : euros(p.valeur, 0)} sur ${p.pack ?? "toutes les formules"}`}</T>
            <T taille={14} couleur={c.gris}>{p.fin ? `Jusqu'au ${jourMois(p.fin)}` : "Sans date de fin"}</T>
          </View>
          <Switch accessibilityLabel={`${p.nom} active`} value={p.actif} disabled={enCours === p.id} onValueChange={() => void basculer(p)} trackColor={{ true: c.accent, false: c.surfaceForte }} />
        </Carte>
      ))}
    </Page>
  );
}
