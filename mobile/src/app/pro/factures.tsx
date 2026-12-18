import Euro from "lucide-react-native/icons/euro";
import FileText from "lucide-react-native/icons/file-text";
import { useState } from "react";
import { View } from "react-native";
import { avertir } from "@/lib/actions";
import { dateCourte, euros, pluriel } from "@/lib/format";
import { ouvrirPdf } from "@/lib/pdf";
import { useRequete } from "@/lib/requete";
import { c } from "@/lib/theme";
import type { StatutPaiement } from "@/lib/types";
import { Carte, Etat, GrandTitre, Ligne, Liste, Page, T, Tuile, Vide } from "@/ui/base";
import { PastillePaiement } from "@/ui/rdv";

type Facture = { id: string; numero: string; date: string; echeance: string | null; vehicule: string | null; prestation: string; ttc: number; reste: number; statut: StatutPaiement };

export default function FacturesPro() {
  const { donnees: d, erreur, chargement, recharger } = useRequete<{ resteDu: number; factures: Facture[] }>("/api/pro/mobile/factures");
  const [ouverture, setOuverture] = useState<string | null>(null);
  const dues = d?.factures.filter((f) => f.reste > 0) ?? [];
  const echeance = dues.map((f) => f.echeance).filter(Boolean).sort()[0];
  const ouvrir = async (f: Facture) => {
    if (ouverture) return;
    setOuverture(f.id);
    try {
      await ouvrirPdf(`/api/pro/factures/${f.id}/pdf`, f.numero);
    } catch {
      avertir("Facture indisponible", "Réessayez dans un instant.");
    } finally {
      setOuverture(null);
    }
  };
  return (
    <Page rafraichir={() => void recharger()} enCours={chargement} entete={<GrandTitre>Factures</GrandTitre>}>
      <Etat erreur={erreur} vide={!d} reessayer={() => void recharger()} />
      {d && (
        <Carte style={{ gap: 4 }}>
          <View style={{ marginBottom: 8 }}><Tuile icone={Euro} ton={dues.length ? "jaune" : "vert"} /></View>
          <T couleur={c.gris}>À régler</T>
          <T poids="tresGras" taille={28}>{`${euros(d.resteDu)} TTC`}</T>
          <T taille={14} couleur={c.gris}>{dues.length ? `${pluriel(dues.length, "facture")}${echeance ? ` · prochaine échéance le ${dateCourte(echeance)}` : ""}` : "Tout est réglé."}</T>
          {dues.length > 0 && <T taille={14} couleur={c.gris}>Règlement par virement : les coordonnées bancaires figurent sur chaque facture.</T>}
        </Carte>
      )}
      {d?.factures.length === 0 && <Vide>Aucune facture. La première suivra votre première prestation.</Vide>}
      {!!d?.factures.length && (
        <Liste>
          {d.factures.map((f) => (
            <Ligne
              key={f.id}
              icone={FileText}
              titre={f.numero}
              detail={ouverture === f.id ? "Ouverture…" : `${dateCourte(f.date)}${f.vehicule ? ` · ${f.vehicule}` : ""}${f.reste > 0 && f.echeance ? `\nÉchéance ${dateCourte(f.echeance)}` : ""}`}
              onPress={() => void ouvrir(f)}
              droite={<View style={{ alignItems: "flex-end", gap: 5 }}><T poids="gras">{euros(f.ttc)}</T><PastillePaiement statut={f.statut} /></View>}
            />
          ))}
        </Liste>
      )}
    </Page>
  );
}
