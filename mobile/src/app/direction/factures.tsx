import Euro from "lucide-react-native/icons/euro";
import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { avertir, confirmer } from "@/lib/actions";
import { api } from "@/lib/api";
import { dateCourte, euros } from "@/lib/format";
import { ouvrirPdf } from "@/lib/pdf";
import { useRequete } from "@/lib/requete";
import type { StatutPaiement } from "@/lib/types";
import { Barre, Bouton, Champ, Etat, Ligne, Liste, Page, T, Vide } from "@/ui/base";
import { PastillePaiement } from "@/ui/rdv";
import { c } from "@/lib/theme";
import { Ajouter } from "@/ui/formulaire";

type Reponse = { total: number; factures: { id: string; token: string; numero: string; client: string; date: string; echeance: string | null; montant: number; statut: StatutPaiement }[] };

export default function Factures() {
  const { donnees, erreur, chargement, recharger } = useRequete<Reponse>("/api/direction/factures");
  const [q, setQ] = useState("");
  const [ouverture, setOuverture] = useState<string | null>(null);
  const filtre = q.trim().toLowerCase();
  const liste = donnees?.factures.filter((f) => !filtre || `${f.numero} ${f.client}`.toLowerCase().includes(filtre)) ?? [];
  const [choisie, setChoisie] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  // Le numéro d'une facture suit celui de la précédente, sans trou : elle naît
  // d'une prestation encaissée, jamais d'une saisie libre.
  const creer = async () => {
    if (await confirmer("Créer une facture", "Elle se crée toute seule, avec son numéro, quand la prestation est terminée et payée. Créez le rendez-vous, puis terminez-le depuis votre tournée.", "Créer le rendez-vous")) router.push("/direction/nouveau");
  };
  const envoyer = async (f: Reponse["factures"][number]) => {
    if (!(await confirmer("Envoyer la facture ?", `${f.client} la reçoit par e-mail.`, "Envoyer"))) return;
    setEnvoi(true);
    try {
      const r = await api<{ envoye: boolean; erreur?: string }>(`/api/facturation/${f.id}/email`, { methode: "POST", corps: {} });
      avertir(r.envoye ? "Facture envoyée" : "Facture non envoyée", r.envoye ? f.numero : r.erreur);
    } catch (e) {
      avertir("Facture non envoyée", e instanceof Error ? e.message : undefined);
    }
    setEnvoi(false);
  };
  const ouvrir = async (f: Reponse["factures"][number]) => {
    if (ouverture) return;
    setOuverture(f.id);
    try {
      await ouvrirPdf(`/suivi/${f.token}/facture/pdf`, f.numero);
    } catch {
      avertir("Facture indisponible", "Réessayez dans un instant.");
    } finally {
      setOuverture(null);
    }
  };
  return (
    <Page rafraichir={() => void recharger()} enCours={chargement} barre={<Barre titre="Factures" droite={<Ajouter label="Nouvelle facture" onPress={() => void creer()} />} />}>
      <Champ placeholder="Rechercher un numéro, un client…" value={q} onChangeText={setQ} autoCorrect={false} />
      <Etat erreur={erreur} vide={!donnees} reessayer={() => void recharger()} />
      {donnees && liste.length === 0 && <Vide>Aucune facture.</Vide>}
      {liste.length > 0 && (
        <Liste>
          {liste.map((f) => (
            <View key={f.id}>
            <Ligne
              icone={Euro}
              titre={f.numero}
              detail={`${f.client}\n${f.echeance && f.statut !== "PAYEE" ? `Échéance ${dateCourte(f.echeance)}` : dateCourte(f.date)}`}
              onPress={() => setChoisie(choisie === f.id ? null : f.id)}
              droite={<View style={{ alignItems: "flex-end", gap: 5 }}><T poids="gras">{euros(f.montant)}</T><PastillePaiement statut={f.statut} /></View>}
            />
            {choisie === f.id && (
              <View style={{ flexDirection: "row", gap: 10, paddingHorizontal: 16, paddingBottom: 16 }}>
                <Bouton genre="pale" style={{ flex: 1 }} enCours={ouverture === f.id} onPress={() => void ouvrir(f)}>Voir</Bouton>
                <Bouton genre="pale" style={{ flex: 1 }} enCours={envoi} onPress={() => void envoyer(f)}>Envoyer</Bouton>
              </View>
            )}
            </View>
          ))}
        </Liste>
      )}
      {donnees && donnees.total > donnees.factures.length && <T taille={14} couleur={c.gris} style={{ textAlign: "center" }}>{`Les ${donnees.factures.length} dernières sur ${donnees.total}.`}</T>}
    </Page>
  );
}
