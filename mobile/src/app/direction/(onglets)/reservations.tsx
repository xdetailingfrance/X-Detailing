import { router, useLocalSearchParams } from "expo-router";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import Plus from "lucide-react-native/icons/plus";
import Search from "lucide-react-native/icons/search";
import { useState } from "react";
import { View } from "react-native";
import { useDiffere } from "@/lib/differe";
import { useRequete } from "@/lib/requete";
import { c } from "@/lib/theme";
import type { LigneRdv } from "@/lib/types";
import { BoutonIcone, Champ, Choix, Etat, GrandTitre, Liste, Page, Pastille, Puce, Puces, T, Vide } from "@/ui/base";
import { LigneRendezVous, PastilleStatut } from "@/ui/rdv";

type Filtre = "TOUTES" | "EN_ATTENTE" | "CONFIRME";

export default function Reservations() {
  const { statut, appel } = useLocalSearchParams<{ statut?: string; appel?: string }>();
  const [vue, setVue] = useState<"avenir" | "passees" | "toutes">("avenir");
  const [filtre, setFiltre] = useState<Filtre>("TOUTES");
  const [q, setQ] = useState("");
  const recherche = useDiffere(q);
  // Arrivée depuis l'accueil : `appel` change à chaque fois, pour que le
  // raccourci fonctionne aussi la deuxième.
  const [traite, setTraite] = useState<string | undefined>();
  if (statut === "EN_ATTENTE" && appel !== traite) {
    setTraite(appel);
    setVue("avenir");
    setFiltre("EN_ATTENTE");
  }

  const { donnees, erreur, chargement, recharger } = useRequete<{ rendezVous: LigneRdv[]; tronque: boolean }>(
    `/api/direction/reservations?vue=${vue}&q=${encodeURIComponent(recherche)}`, true
  );
  const tous = donnees?.rendezVous ?? [];
  const nombre = (f: Filtre) => (f === "TOUTES" ? tous.length : tous.filter((r) => r.statut === f).length);
  const affiches = filtre === "TOUTES" ? tous : tous.filter((r) => r.statut === filtre);

  return (
    <Page rafraichir={() => void recharger()} enCours={chargement} entete={<GrandTitre droite={<BoutonIcone icone={Plus} label="Nouveau rendez-vous" onPress={() => router.push("/direction/nouveau")} />}>Réservations</GrandTitre>}>
      <Choix valeur={vue} onChange={setVue} options={[{ valeur: "avenir", libelle: "À venir" }, { valeur: "passees", libelle: "Passées" }, { valeur: "toutes", libelle: "Toutes" }]} />
      <Champ icone={Search} placeholder="Client, téléphone, plaque, facture…" value={q} onChangeText={setQ} autoCorrect={false} clearButtonMode="while-editing" />
      <Puces defile>
        {([["TOUTES", "Toutes"], ["EN_ATTENTE", "À confirmer"], ["CONFIRME", "Confirmées"]] as const).map(([v, l]) => (
          <Puce key={v} actif={filtre === v} onPress={() => setFiltre(v)}>{`${l}  ${donnees ? nombre(v) : ""}`.trim()}</Puce>
        ))}
      </Puces>
      <Etat erreur={erreur} vide={!donnees} reessayer={() => void recharger()} />
      {donnees && affiches.length === 0 && <Vide icone={Search} titre="Aucune réservation">{q ? "Essayez un autre nom, une plaque ou un numéro de facture." : "Rien dans cette liste pour le moment."}</Vide>}
      {affiches.length > 0 && (
        <Liste>
          {affiches.map((r) => (
            <LigneRendezVous
              key={r.id}
              rdv={r}
              avecJour
              couleur={r.pro ? c.orange : c.accent}
              onPress={() => router.push(`/direction/rdv/${r.id}`)}
              droite={<ChevronRight color={c.encre} size={18} />}
              extra={
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 6 }}>
                  <PastilleStatut statut={r.statut} />
                  {r.pro ? <Pastille>Pro</Pastille> : r.acompteStatut === "PAYE" ? <Pastille ton="vert">Acompte payé</Pastille> : r.acompteStatut === "AUTORISE" ? <Pastille ton="orange">À accepter</Pastille> : r.acompteStatut === "EN_ATTENTE_PAIEMENT" ? <Pastille ton="gris">Acompte dû</Pastille> : null}
                </View>
              }
            />
          ))}
        </Liste>
      )}
      {donnees?.tronque && <T taille={14} couleur={c.gris} style={{ textAlign: "center" }}>Seules les 100 premières sont affichées : précisez la recherche.</T>}
    </Page>
  );
}
