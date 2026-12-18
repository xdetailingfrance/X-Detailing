import { router } from "expo-router";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { useDiffere } from "@/lib/differe";
import { initiales, jourCourt, pluriel } from "@/lib/format";
import { useRequete } from "@/lib/requete";
import { c } from "@/lib/theme";
import { Champ, Etat, GrandTitre, Liste, Page, Puce, Puces, T, Vide } from "@/ui/base";

type Reponse = {
  total: number; pros: number; tronque: boolean;
  clients: { id: string; nom: string; pro: boolean; ville: string | null; vehicule: string | null; nbVehicules: number; nbRdv: number; dernierRdv: string | null }[];
};

export default function Clients() {
  const [q, setQ] = useState("");
  const [type, setType] = useState<"tous" | "particuliers" | "pros">("tous");
  const recherche = useDiffere(q);
  const { donnees, erreur, chargement, recharger } = useRequete<Reponse>(`/api/direction/clients?type=${type}&q=${encodeURIComponent(recherche)}`);
  // Les totaux ne dépendent pas du filtre : on garde les derniers connus.
  const [totaux, setTotaux] = useState<{ total: number; pros: number } | null>(null);
  if (donnees && (totaux?.total !== donnees.total || totaux.pros !== donnees.pros)) setTotaux({ total: donnees.total, pros: donnees.pros });
  const compte = (v: typeof type) => (!totaux ? "" : v === "tous" ? totaux.total : v === "pros" ? totaux.pros : totaux.total - totaux.pros);

  return (
    <Page rafraichir={() => void recharger()} enCours={chargement} entete={<GrandTitre>Clients</GrandTitre>}>
      <Champ placeholder="Nom, e-mail, téléphone, ville…" value={q} onChangeText={setQ} autoCorrect={false} clearButtonMode="while-editing" />
      <Puces>
        {([["tous", "Tous"], ["particuliers", "Particuliers"], ["pros", "Pros"]] as const).map(([v, l]) => (
          <Puce key={v} ton="nuit" actif={type === v} onPress={() => setType(v)}>{`${l}  ${compte(v)}`.trim()}</Puce>
        ))}
      </Puces>
      <Etat erreur={erreur} vide={!donnees} reessayer={() => void recharger()} />
      {donnees?.clients.length === 0 && <Vide>Aucun client trouvé.</Vide>}
      {!!donnees?.clients.length && (
        <Liste>
          {donnees.clients.map((x) => (
            <Pressable key={x.id} accessibilityRole="button" onPress={() => router.push(`/direction/client/${x.id}`)} style={{ flexDirection: "row", alignItems: "center", gap: 13, padding: 15 }}>
              <View style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: x.pro ? c.orangePale : c.violetPale, alignItems: "center", justifyContent: "center" }}>
                <T poids="gras" couleur={x.pro ? c.orange : c.violet}>{initiales(x.nom)}</T>
              </View>
              <View style={{ flex: 1 }}>
                <T poids="demi">{x.nom}</T>
                <T taille={13.5} couleur={c.gris}>{[x.ville, x.pro ? pluriel(x.nbVehicules, "véhicule") : x.vehicule].filter(Boolean).join(" · ")}</T>
              </View>
              <View style={{ alignItems: "flex-end" }}>
                <T poids="demi" taille={14.5}>{`${x.nbRdv} RDV`}</T>
                {x.dernierRdv && <T taille={13} couleur={c.gris}>{jourCourt(x.dernierRdv)}</T>}
              </View>
              <ChevronRight color={c.grisClair} size={18} />
            </Pressable>
          ))}
        </Liste>
      )}
      {donnees?.tronque && <T taille={13.5} couleur={c.gris} style={{ textAlign: "center" }}>Seuls les 100 plus récents sont affichés : précisez la recherche.</T>}
    </Page>
  );
}
