import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { avertir, confirmer } from "@/lib/actions";
import { api } from "@/lib/api";
import { euros, jourMois, midi } from "@/lib/format";
import { useRequete } from "@/lib/requete";
import { Barre, Bouton, Champ, Choix, Etat, Page, Puce } from "@/ui/base";
import { ChoixJour } from "@/ui/ChoixCreneau";
import { Bascule, Bloc, nombre } from "@/ui/formulaire";
import type { Formules } from "./nouveau-devis";

export default function NouvellePromotion() {
  const { donnees: catalogue, erreur, recharger } = useRequete<Formules>("/api/direction/formules");
  const [nom, setNom] = useState("");
  const [type, setType] = useState<"POURCENT" | "MONTANT">("POURCENT");
  const [valeur, setValeur] = useState("");
  const [packId, setPackId] = useState<string | null>(null);
  const [debut, setDebut] = useState<string | null>(null);
  const [fin, setFin] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);
  if (!catalogue) return <Page barre={<Barre titre="Nouvelle promotion" />}><Etat erreur={erreur} vide reessayer={() => void recharger()} /></Page>;

  const n = nombre(valeur);
  const valable = !!nom.trim() && n != null && n > 0 && (type === "MONTANT" || n <= 100) && debut !== "" && fin !== "" && !(debut && fin && fin < debut);
  const creer = async () => {
    const formule = catalogue.formules.find((p) => p.id === packId)?.nom.trim() ?? "toutes les formules";
    const quand = debut ? `à partir du ${jourMois(midi(debut))}` : "dès maintenant";
    if (!(await confirmer("Lancer cette promotion ?", `−${type === "POURCENT" ? `${String(n).replace(".", ",")} %` : euros(n!, 0)} sur ${formule}, ${quand}. Les prix changent sur le site et dans l'application.`, "Lancer"))) return;
    setEnCours(true);
    try {
      await api("/api/promotions", { corps: { nom: nom.trim(), type, valeur: n, packId, debut, fin } });
      router.back();
    } catch (e) {
      avertir("Promotion non créée", e instanceof Error ? e.message : undefined);
      setEnCours(false);
    }
  };

  return (
    <Page barre={<Barre titre="Nouvelle promotion" />} pied={<Bouton inactif={!valable} enCours={enCours} onPress={() => void creer()}>Lancer la promotion</Bouton>}>
      <Champ nom="Nom, tel que les clients le lisent" placeholder="Offre de rentrée" maxLength={80} value={nom} onChangeText={setNom} />
      <Bloc titre="Remise">
        <Choix valeur={type} onChange={setType} options={[{ valeur: "POURCENT", libelle: "En pourcentage" }, { valeur: "MONTANT", libelle: "En euros" }]} />
        <Champ nom={type === "POURCENT" ? "Pourcentage" : "Montant en euros"} keyboardType="decimal-pad" value={valeur} onChangeText={setValeur} />
      </Bloc>
      <Bloc titre="Formule">
        <View style={{ gap: 8 }}>
          <Puce actif={packId === null} onPress={() => setPackId(null)}>Toutes les formules</Puce>
          {catalogue.formules.map((p) => <Puce key={p.id} actif={packId === p.id} onPress={() => setPackId(p.id)}>{p.nom.trim()}</Puce>)}
        </View>
      </Bloc>
      <Bloc titre="Dates">
        <Bascule titre="Commencer plus tard" valeur={debut !== null} onChange={(v) => setDebut(v ? "" : null)} />
        {debut !== null && <ChoixJour jour={debut} onChange={setDebut} />}
        <Bascule titre="Fixer une date de fin" detail="Sinon, elle dure jusqu'à ce que vous la suspendiez." valeur={fin !== null} onChange={(v) => setFin(v ? "" : null)} />
        {fin !== null && <ChoixJour jour={fin} onChange={setFin} />}
      </Bloc>
    </Page>
  );
}
