import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { avertir, confirmer } from "@/lib/actions";
import { api } from "@/lib/api";
import { duree, euros, jourLong, midi, pluriel } from "@/lib/format";
import { useRequete } from "@/lib/requete";
import { CATEGORIES, type Categorie } from "@/lib/types";
import { Bouton, Carte, Champ, Encart, Etat, GrandTitre, Page, Puce, Puces, Rubrique, T, Vide } from "@/ui/base";
import { ChoixJour } from "@/ui/ChoixCreneau";

type Formulaire = {
  ouvert: boolean; horizonJours: number;
  catalogue: Partial<Record<Categorie, { packId: string; nom: string; dureeMinutes: number; ht: number }[]>>;
  sites: { id: string; libelle: string | null; adresse: string; ville: string }[];
  vehicules: { plaque: string; modele: string | null; categorie: Categorie }[];
};

export default function Reserver() {
  const { donnees: d, erreur, recharger } = useRequete<Formulaire>("/api/pro/mobile/reserver");
  const [categorie, setCategorie] = useState<Categorie>("BERLINE");
  const [plaques, setPlaques] = useState<string[]>([]);
  const [plaque, setPlaque] = useState("");
  const [packId, setPackId] = useState("");
  const [siteId, setSiteId] = useState("");
  const [jour, setJour] = useState("");
  const [heure, setHeure] = useState("");
  const [cles, setCles] = useState("");
  const [commentaire, setCommentaire] = useState("");
  const [enCours, setEnCours] = useState(false);

  const formules = d?.catalogue[categorie] ?? [];
  const pack = formules.find((p) => p.packId === packId);
  const site = d?.sites.find((s) => s.id === siteId) ?? d?.sites[0];
  const { donnees: libres, erreur: erreurCreneaux } = useRequete<{ creneaux: string[] }>(
    pack && jour ? `/api/pro/disponibilites?jour=${jour}&packId=${pack.packId}&categorie=${categorie}${site ? `&site=${site.id}` : ""}` : null
  );
  if (!d) return <Page entete={<GrandTitre>Réserver</GrandTitre>}><Etat erreur={erreur} vide reessayer={() => void recharger()} /></Page>;
  if (!d.ouvert) return <Page entete={<GrandTitre>Réserver</GrandTitre>}><Vide>La réservation ouvrira dès que votre contrat sera actif. Contactez X Detailing.</Vide></Page>;

  const ajouter = () => {
    const p = plaque.trim().toUpperCase();
    if (p && !plaques.includes(p)) setPlaques([...plaques, p]);
    setPlaque("");
  };
  const connus = d.vehicules.filter((v) => v.categorie === categorie);
  const pret = pack && site && jour && heure && plaques.length > 0;

  const valider = async () => {
    if (!pret) return;
    const suite = plaques.length > 1 ? " Les véhicules s'enchaînent sur les créneaux libres suivants." : "";
    if (!(await confirmer("Réserver ?", `${pluriel(plaques.length, "véhicule")}, ${jourLong(midi(jour)).toLowerCase()} à ${heure}, ${euros(pack.ht * plaques.length)} HT.${suite}`, "Réserver"))) return;
    setEnCours(true);
    try {
      const r = await api<{ refus?: { plaque?: string; erreur: string }[] }>("/api/pro/reservations", {
        corps: {
          jour, heure, packId: pack.packId, categorie, siteId: site.id,
          vehicules: plaques.map((p) => ({ plaque: p, modele: d.vehicules.find((v) => v.plaque === p)?.modele ?? null })),
          emplacementCles: cles.trim() || null, commentaire: commentaire.trim() || null,
        },
      });
      if (r.refus?.length) avertir("Réservation partielle", r.refus.map((x) => [x.plaque, x.erreur].filter(Boolean).join(" : ")).join("\n"));
      else avertir("C'est réservé", "Vous retrouvez ce passage dans le premier onglet.");
      setPlaques([]);
      setHeure("");
      setCommentaire("");
      router.navigate("/pro");
    } catch (e) {
      avertir("Réservation impossible", e instanceof Error ? e.message : undefined);
    } finally {
      setEnCours(false);
    }
  };

  return (
    <Page entete={<GrandTitre>Réserver</GrandTitre>} pied={<Bouton enCours={enCours} inactif={!pret} onPress={() => void valider()}>{pack && plaques.length > 0 ? `Réserver · ${euros(pack.ht * plaques.length)} HT` : "Réserver"}</Bouton>}>
      <Rubrique>Type de véhicule</Rubrique>
      <Puces>{CATEGORIES.map((k) => <Puce key={k.valeur} actif={categorie === k.valeur} onPress={() => { setCategorie(k.valeur); setPlaques([]); setHeure(""); }}>{k.libelle}</Puce>)}</Puces>
      <Rubrique>Véhicules</Rubrique>
      <Puces>
        {[...connus.map((v) => v.plaque), ...plaques.filter((p) => !connus.some((v) => v.plaque === p))].map((p) => (
          <Puce key={p} actif={plaques.includes(p)} onPress={() => setPlaques(plaques.includes(p) ? plaques.filter((x) => x !== p) : [...plaques, p])}>
            {[p, connus.find((v) => v.plaque === p)?.modele].filter(Boolean).join(" · ")}
          </Puce>
        ))}
      </Puces>
      <Champ placeholder="Autre plaque : AB-123-CD" value={plaque} onChangeText={setPlaque} autoCapitalize="characters" autoCorrect={false} returnKeyType="done" onSubmitEditing={ajouter} onBlur={ajouter} />
      <Rubrique>Prestation</Rubrique>
      {formules.length === 0 ? <Vide>Aucune prestation prévue au contrat pour ce type de véhicule.</Vide> : (
        <View style={{ gap: 9 }}>{formules.map((p) => <Puce key={p.packId} actif={p.packId === packId} onPress={() => { setPackId(p.packId); setHeure(""); }}>{`${p.nom} · ${euros(p.ht)} HT · ${duree(p.dureeMinutes)}`}</Puce>)}</View>
      )}
      {d.sites.length > 1 && <Rubrique>Lieu</Rubrique>}
      {d.sites.length > 1 && <Puces>{d.sites.map((s) => <Puce key={s.id} actif={s.id === site?.id} onPress={() => setSiteId(s.id)}>{s.libelle ?? `${s.adresse}, ${s.ville}`}</Puce>)}</Puces>}
      {d.sites.length === 0 && <Encart ton="jaune">Aucun site d&apos;intervention : ajoutez-en un depuis votre espace sur le site.</Encart>}
      <Rubrique>Jour et heure</Rubrique>
      <ChoixJour jour={jour} horizon={d.horizonJours} onChange={(j) => { setJour(j); setHeure(""); }} />
      {!pack && jour !== "" && <T>Choisissez d&apos;abord une prestation.</T>}
      {erreurCreneaux && <Encart ton="rouge">{erreurCreneaux}</Encart>}
      {libres && (libres.creneaux.length === 0 ? <Vide>Aucun créneau libre ce jour-là.</Vide> : <Puces>{libres.creneaux.map((h) => <Puce key={h} actif={heure === h} onPress={() => setHeure(h)}>{h}</Puce>)}</Puces>)}
      <Carte style={{ gap: 14 }}>
        <Champ nom="Où sont les clés ? (facultatif)" value={cles} onChangeText={setCles} maxLength={120} />
        <Champ nom="Commentaire (facultatif)" value={commentaire} onChangeText={setCommentaire} multiline maxLength={500} />
      </Carte>
    </Page>
  );
}
