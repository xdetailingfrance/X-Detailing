import FileText from "lucide-react-native/icons/file-text";
import { router } from "expo-router";
import { View } from "react-native";
import { appeler, avertir, confirmer } from "@/lib/actions";
import { api } from "@/lib/api";
import { dateCourte, euros } from "@/lib/format";
import { useRequete } from "@/lib/requete";
import { useState } from "react";
import { Barre, Bouton, Carte, Choix, Etat, Info, Page, Pastille, T, Tuile, Vide } from "@/ui/base";
import { Ajouter } from "@/ui/formulaire";
import { c } from "@/lib/theme";

type StatutDevis = "BROUILLON" | "ENVOYE" | "CONSULTE" | "ACCEPTE" | "ACOMPTE_PAYE" | "RDV_CREE" | "REFUSE";
type Devis = { id: string; numeroDevis: string | null; nomClient: string; raisonSociale: string | null; prixTotal: number; statut: StatutDevis; createdAt: string; vehiculeDescription: string; telephoneClient: string; ville: string; pack: { nom: string } };
const LIBELLES: Record<StatutDevis, [string, "gris" | "accent" | "jaune" | "vert" | "rouge"]> = {
  BROUILLON: ["Brouillon", "gris"], ENVOYE: ["Envoyé", "accent"], CONSULTE: ["Consulté", "jaune"], ACCEPTE: ["Accepté", "vert"],
  ACOMPTE_PAYE: ["Acompte payé", "vert"], RDV_CREE: ["RDV créé", "gris"], REFUSE: ["Refusé", "rouge"],
};
const EN_COURS: StatutDevis[] = ["BROUILLON", "ENVOYE", "CONSULTE", "ACCEPTE", "ACOMPTE_PAYE"];

export default function ListeDevis() {
  const { donnees, erreur, chargement, recharger } = useRequete<{ devis: Devis[] }>("/api/direction/devis");
  const [vue, setVue] = useState<"cours" | "tous">("cours");
  const [envoi, setEnvoi] = useState<string | null>(null);
  const liste = donnees?.devis.filter((d) => vue === "tous" || EN_COURS.includes(d.statut)) ?? [];
  const envoyer = async (d: Devis) => {
    if (!(await confirmer("Envoyer ce devis ?", `${d.nomClient} le reçoit par e-mail.`, "Envoyer"))) return;
    setEnvoi(d.id);
    try {
      const r = await api<{ envoi?: { envoye: boolean; erreur?: string } }>(`/api/devis/${d.id}/envoyer`, { methode: "POST", corps: {} });
      if (r.envoi && !r.envoi.envoye) avertir("E-mail non parti", r.envoi.erreur);
    } catch (e) {
      avertir("Devis non envoyé", e instanceof Error ? e.message : undefined);
    }
    await recharger();
    setEnvoi(null);
  };
  return (
    <Page rafraichir={() => void recharger()} enCours={chargement} barre={<Barre titre="Devis" droite={<Ajouter label="Nouveau devis" onPress={() => router.push("/direction/nouveau-devis")} />} />}>
      <Choix valeur={vue} onChange={setVue} options={[{ valeur: "cours", libelle: "En cours" }, { valeur: "tous", libelle: "Tous" }]} />
      <Etat erreur={erreur} vide={!donnees} reessayer={() => void recharger()} />
      {donnees && liste.length === 0 && <Vide>Aucun devis.</Vide>}
      {liste.map((d) => (
        <Carte key={d.id} style={{ gap: 12 }}>
          <View style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
            <Tuile icone={FileText} />
            <View style={{ flex: 1 }}>
              <T poids="gras" taille={16}>{d.raisonSociale ?? d.nomClient}</T>
              <T taille={14} couleur={c.gris}>{[d.numeroDevis, dateCourte(d.createdAt)].filter(Boolean).join(" · ")}</T>
            </View>
            <Pastille ton={LIBELLES[d.statut][1]}>{LIBELLES[d.statut][0]}</Pastille>
          </View>
          <Info nom={d.pack.nom} valeur={euros(d.prixTotal)} />
          <T taille={14} couleur={c.gris}>{[d.vehiculeDescription, d.ville].filter(Boolean).join(" · ")}</T>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Bouton genre="pale" style={{ flex: 1 }} onPress={() => void appeler(d.telephoneClient)}>Appeler</Bouton>
            {d.statut === "BROUILLON" && <Bouton style={{ flex: 1 }} enCours={envoi === d.id} onPress={() => void envoyer(d)}>Envoyer</Bouton>}
          </View>
        </Carte>
      ))}
    </Page>
  );
}
