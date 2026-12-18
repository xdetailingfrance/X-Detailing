import Euro from "lucide-react-native/icons/euro";
import { useState } from "react";
import { View } from "react-native";
import { avertir } from "@/lib/actions";
import { dateCourte, euros } from "@/lib/format";
import { ouvrirPdf } from "@/lib/pdf";
import { useRequete } from "@/lib/requete";
import type { StatutPaiement } from "@/lib/types";
import { Barre, Champ, Etat, Ligne, Liste, Page, T, Vide } from "@/ui/base";
import { PastillePaiement } from "@/ui/rdv";
import { c } from "@/lib/theme";

type Reponse = { total: number; factures: { id: string; token: string; numero: string; client: string; date: string; echeance: string | null; montant: number; statut: StatutPaiement }[] };

export default function Factures() {
  const { donnees, erreur, chargement, recharger } = useRequete<Reponse>("/api/direction/factures");
  const [q, setQ] = useState("");
  const [ouverture, setOuverture] = useState<string | null>(null);
  const filtre = q.trim().toLowerCase();
  const liste = donnees?.factures.filter((f) => !filtre || `${f.numero} ${f.client}`.toLowerCase().includes(filtre)) ?? [];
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
    <Page rafraichir={() => void recharger()} enCours={chargement} entete={<Barre titre="Factures" />}>
      <Champ placeholder="Rechercher un numéro, un client…" value={q} onChangeText={setQ} autoCorrect={false} />
      <Etat erreur={erreur} vide={!donnees} reessayer={() => void recharger()} />
      {donnees && liste.length === 0 && <Vide>Aucune facture.</Vide>}
      {liste.length > 0 && (
        <Liste>
          {liste.map((f) => (
            <Ligne
              key={f.id}
              icone={Euro}
              titre={f.numero}
              detail={ouverture === f.id ? "Ouverture…" : `${f.client}\n${f.echeance && f.statut !== "PAYEE" ? `Échéance ${dateCourte(f.echeance)}` : dateCourte(f.date)}`}
              onPress={() => void ouvrir(f)}
              droite={<View style={{ alignItems: "flex-end", gap: 5 }}><T poids="gras">{euros(f.montant)}</T><PastillePaiement statut={f.statut} /></View>}
            />
          ))}
        </Liste>
      )}
      {donnees && donnees.total > donnees.factures.length && <T taille={13.5} couleur={c.gris} style={{ textAlign: "center" }}>{`Les ${donnees.factures.length} dernières sur ${donnees.total}.`}</T>}
    </Page>
  );
}
