import { router } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { avertir, confirmer } from "@/lib/actions";
import { api } from "@/lib/api";
import { duree, euros } from "@/lib/format";
import { useRequete } from "@/lib/requete";
import { c } from "@/lib/theme";
import { CATEGORIES, type Categorie, type Lieu } from "@/lib/types";
import { Barre, Bouton, Champ, Choix, Encart, Etat, Info, Page, Puce, Puces, T, Vide } from "@/ui/base";
import { ChampAdresse, ecrireLieu, lireLieu } from "@/ui/ChampAdresse";
import { ChoixCreneau } from "@/ui/ChoixCreneau";
import { Bascule, Bloc, nombre } from "@/ui/formulaire";

type Option = { id: string; nom: string; prix: number; unite: string | null; quantiteMax: number | null };
export type Formules = { formules: { id: string; nom: string; dureeMinutes: number; tarifs: { categorie: Categorie; prix: number }[] }[]; options: Option[] };

export default function NouveauDevis() {
  const { donnees: catalogue, erreur, recharger } = useRequete<Formules>("/api/direction/formules");
  const [type, setType] = useState<"PARTICULIER" | "PRO">("PARTICULIER");
  const [f, setF] = useState({ nom: "", societe: "", telephone: "", email: "", vehicule: "", remise: "", frais: "" });
  const [texte, setTexte] = useState("");
  const [lieu, setLieu] = useState<Lieu | null>(null);
  const [categorie, setCategorie] = useState<Categorie | null>(null);
  const [packId, setPackId] = useState("");
  const [options, setOptions] = useState<Record<string, number>>({});
  const [acompte, setAcompte] = useState(true);
  const [dater, setDater] = useState(false);
  const [creneau, setCreneau] = useState({ jour: "", heure: "" });
  const [route, setRoute] = useState<string | null>(null);
  const [enCours, setEnCours] = useState<"envoyer" | "garder" | null>(null);
  const champ = (cle: keyof typeof f) => ({ value: f[cle], onChangeText: (t: string) => setF((p) => ({ ...p, [cle]: t })) });

  const adresse = lieu ?? lireLieu(texte);
  const cle = adresse && ecrireLieu(adresse);
  useEffect(() => {
    if (!cle) return;
    let actif = true;
    const l = lireLieu(cle)!;
    api<{ distanceKm: number; frais: number | null; horsBareme: boolean }>(`/api/deplacement?adresse=${encodeURIComponent(l.adresse)}&ville=${encodeURIComponent(l.ville)}&codePostal=${l.codePostal}`)
      .then((r) => {
        if (!actif) return;
        setF((p) => ({ ...p, frais: r.frais == null ? "" : String(r.frais) }));
        setRoute(r.horsBareme ? `${String(r.distanceKm).replace(".", ",")} km : au-delà du barème, fixez le montant.` : `${String(r.distanceKm).replace(".", ",")} km de route, montant du barème.`);
      })
      .catch((e) => actif && setRoute(e instanceof Error ? e.message : "Distance non calculée : fixez le montant."));
    return () => {
      actif = false;
    };
  }, [cle]);

  if (!catalogue) return <Page barre={<Barre titre="Nouveau devis" />}><Etat erreur={erreur} vide reessayer={() => void recharger()} /></Page>;

  const formules = catalogue.formules.flatMap((p) => {
    const prix = p.tarifs.find((t) => t.categorie === categorie)?.prix;
    return prix == null ? [] : [{ ...p, prix }];
  });
  const pack = formules.find((p) => p.id === packId);
  const remise = f.remise.trim() ? nombre(f.remise) : 0;
  const frais = f.frais.trim() ? nombre(f.frais) : 0;
  const prestations = pack ? pack.prix + catalogue.options.reduce((s, o) => s + o.prix * (options[o.id] ?? 0), 0) : 0;
  const total = Math.round((prestations * (1 - (remise ?? 0) / 100) + (frais ?? 0)) * 100) / 100;
  const manque =
    !f.nom.trim() ? "le nom du client"
    : type === "PRO" && !f.societe.trim() ? "le nom de la société"
    : f.telephone.replace(/\D/g, "").length < 10 ? "le téléphone"
    : !adresse ? "l'adresse complète"
    : !pack ? "la formule"
    : remise == null || remise < 0 || remise > 100 ? "une remise entre 0 et 100 %"
    : frais == null || frais < 0 ? "un déplacement valable"
    : dater && !creneau.heure ? "l'heure du créneau"
    : null;
  const email = /^\S+@\S+\.\S+$/.test(f.email.trim());

  const enregistrer = async (envoyer: boolean) => {
    if (enCours || manque || !adresse) return;
    if (envoyer && !(await confirmer("Envoyer ce devis ?", `${f.nom.trim()} le reçoit par e-mail : ${euros(total)}.`, "Envoyer"))) return;
    setEnCours(envoyer ? "envoyer" : "garder");
    try {
      const r = await api<{ envoi: { envoye: boolean; erreur?: string } | null }>("/api/devis", {
        corps: {
          typeClient: type, nomClient: f.nom.trim(), raisonSociale: f.societe.trim() || null, telephoneClient: f.telephone.trim(), emailClient: f.email.trim() || null,
          ...adresse, categorieVehicule: categorie, vehiculeDescription: f.vehicule.trim(), packId, remisePourcent: remise, fraisDeplacement: frais, avecAcompte: acompte,
          optionIds: Object.entries(options).flatMap(([id, n]) => Array<string>(n).fill(id)),
          ...(dater ? creneau : {}), envoyer,
        },
      });
      if (envoyer && !r.envoi?.envoye) avertir("Devis créé, mais e-mail non parti", r.envoi?.erreur);
      router.back();
    } catch (e) {
      avertir("Devis non créé", e instanceof Error ? e.message : undefined);
      setEnCours(null);
    }
  };
  const compter = (o: Option) => setOptions((p) => ({ ...p, [o.id]: ((p[o.id] ?? 0) + 1) % ((o.quantiteMax ?? 1) + 1) }));

  return (
    <Page
      barre={<Barre titre="Nouveau devis" />}
      pied={
        <>
          <Info nom={manque ? `Il manque ${manque}` : "Total du devis"} valeur={pack ? euros(total) : ""} />
          <View style={{ flexDirection: "row", gap: 12 }}>
            <Bouton genre="pale" style={{ flex: 1 }} inactif={!!manque} enCours={enCours === "garder"} onPress={() => void enregistrer(false)}>Brouillon</Bouton>
            <Bouton style={{ flex: 1 }} inactif={!!manque || !email} enCours={enCours === "envoyer"} onPress={() => void enregistrer(true)}>Envoyer</Bouton>
          </View>
        </>
      }
    >
      <Choix valeur={type} onChange={setType} options={[{ valeur: "PARTICULIER", libelle: "Particulier" }, { valeur: "PRO", libelle: "Professionnel" }]} />
      <Bloc titre="Client">
        {type === "PRO" && <Champ nom="Société" {...champ("societe")} />}
        <Champ nom={type === "PRO" ? "Contact" : "Prénom et nom"} autoCapitalize="words" {...champ("nom")} />
        <Champ nom="Téléphone" keyboardType="phone-pad" {...champ("telephone")} />
        <Champ nom="E-mail" placeholder="Pour lui envoyer le devis" keyboardType="email-address" autoCapitalize="none" autoCorrect={false} {...champ("email")} />
        <ChampAdresse texte={texte} choisi={!!lieu} connues={[]} onChoix={(l) => { setLieu(l); setTexte(ecrireLieu(l)); }} onTexte={(t) => { setTexte(t); setLieu(null); setRoute(null); }} />
      </Bloc>
      <Bloc titre="Véhicule">
        <Puces>{CATEGORIES.map((k) => <Puce key={k.valeur} actif={categorie === k.valeur} onPress={() => setCategorie(k.valeur)}>{k.libelle}</Puce>)}</Puces>
        <Champ nom="Modèle (facultatif)" placeholder="Peugeot 208" {...champ("vehicule")} />
      </Bloc>
      <Bloc titre="Prestation" detail={categorie ? "Au tarif plein : une promotion en cours ne s'applique pas aux devis." : "Choisissez d'abord la catégorie du véhicule."}>
        {categorie && formules.length === 0 && <Vide>Aucune formule tarifée pour ce véhicule.</Vide>}
        {formules.length > 0 && <View style={{ gap: 8 }}>{formules.map((p) => <Puce key={p.id} actif={p.id === packId} onPress={() => setPackId(p.id)}>{`${p.nom.trim()} · ${euros(p.prix, 0)} · ${duree(p.dureeMinutes)}`}</Puce>)}</View>}
        {pack && catalogue.options.length > 0 && (
          <>
            <T poids="moyen" taille={15}>Options</T>
            <Puces>{catalogue.options.map((o) => <Puce key={o.id} actif={!!options[o.id]} onPress={() => compter(o)}>{`${o.nom} · ${euros(o.prix, 0)}${(options[o.id] ?? 0) > 1 ? ` × ${options[o.id]}` : ""}`}</Puce>)}</Puces>
            {catalogue.options.some((o) => (o.quantiteMax ?? 1) > 1) && <T taille={14} couleur={c.gris}>Touchez plusieurs fois une option à l&apos;unité pour en ajouter.</T>}
          </>
        )}
      </Bloc>
      <Bloc titre="Prix">
        <Champ nom="Remise sur la prestation, en %" placeholder="0" keyboardType="decimal-pad" {...champ("remise")} />
        <Champ nom="Déplacement, en euros" placeholder="0" keyboardType="decimal-pad" {...champ("frais")} />
        {route && <T taille={14} couleur={c.gris}>{route}</T>}
        <Bascule titre="Demander un acompte de 10 %" detail="Payé en ligne quand le client accepte." valeur={acompte} onChange={setAcompte} />
      </Bloc>
      <Bloc titre="Créneau">
        <Bascule titre="Proposer une date" detail="Sinon elle se fixe après l'accord du client." valeur={dater} onChange={setDater} />
        {dater && <ChoixCreneau valeur={creneau} onChange={setCreneau} />}
      </Bloc>
      {!manque && !email && <Encart ton="jaune">Sans e-mail valable, le devis ne peut être que gardé en brouillon.</Encart>}
    </Page>
  );
}
