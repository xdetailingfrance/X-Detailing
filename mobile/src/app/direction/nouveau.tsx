import { router, useLocalSearchParams } from "expo-router";
import User from "lucide-react-native/icons/user";
import UserPlus from "lucide-react-native/icons/user-plus";
import { useState } from "react";
import { View } from "react-native";
import { avertir, confirmer } from "@/lib/actions";
import { api } from "@/lib/api";
import { useDiffere } from "@/lib/differe";
import { euros, jourLong, midi } from "@/lib/format";
import { arrondi, enTexte, formulesPour, nombre, type Formules } from "@/lib/prix";
import { useRequete } from "@/lib/requete";
import { c } from "@/lib/theme";
import { CATEGORIES, type Categorie } from "@/lib/types";
import { Barre, Bouton, Carte, Champ, Encart, Etat, Info, Ligne, Liste, Page, Puce, Puces, Rubrique, T, Vide } from "@/ui/base";
import { ChoixCreneau } from "@/ui/ChoixCreneau";
import { Bascule, Bloc } from "@/ui/formulaire";
import { ChoixFormule, ChoixOptions, optionIds, totalOptions } from "@/ui/Tarification";
import type { FicheClient } from "./client/[id]";

export default function NouveauRdv() {
  const params = useLocalSearchParams<{ client?: string; jour?: string }>();
  const [clientId, setClientId] = useState(params.client ?? "");
  const [creation, setCreation] = useState(false);
  if (clientId) return <Rdv clientId={clientId} jour={params.jour ?? ""} />;
  if (creation) return <NouveauClient annuler={() => setCreation(false)} cree={setClientId} />;
  return <ChoixClient choisir={setClientId} creer={() => setCreation(true)} />;
}

function ChoixClient({ choisir, creer }: { choisir: (id: string) => void; creer: () => void }) {
  const [q, setQ] = useState("");
  const recherche = useDiffere(q);
  const { donnees, erreur, recharger } = useRequete<{ clients: { id: string; nom: string; telephone: string; ville: string | null }[] }>(
    `/api/direction/clients?type=particuliers&q=${encodeURIComponent(recherche)}`
  );
  return (
    <Page barre={<Barre titre="Nouveau rendez-vous" />}>
      <Champ nom="Pour quel client ?" placeholder="Nom, téléphone, ville…" value={q} onChangeText={setQ} autoCorrect={false} />
      <Liste>{[<Ligne key="n" icone={UserPlus} titre="Nouveau client" detail="Saisir ses coordonnées" onPress={creer} />]}</Liste>
      <Etat erreur={erreur} vide={!donnees} reessayer={() => void recharger()} />
      {donnees?.clients.length === 0 && <Vide>Aucun client trouvé.</Vide>}
      {!!donnees?.clients.length && <Liste>{donnees.clients.slice(0, 20).map((x) => <Ligne key={x.id} icone={User} titre={x.nom} detail={[x.telephone, x.ville].filter(Boolean).join(" · ")} onPress={() => choisir(x.id)} />)}</Liste>}
    </Page>
  );
}

function NouveauClient({ annuler, cree }: { annuler: () => void; cree: (id: string) => void }) {
  const [f, setF] = useState({ prenom: "", nom: "", telephone: "", email: "", adresse: "", codePostal: "", ville: "", modele: "" });
  const [categorie, setCategorie] = useState<Categorie | null>(null);
  const [enCours, setEnCours] = useState(false);
  const champ = (cle: keyof typeof f) => ({ value: f[cle], onChangeText: (t: string) => setF((p) => ({ ...p, [cle]: t })) });
  const complet = [f.prenom, f.nom, f.telephone, f.adresse, f.ville].every((v) => v.trim()) && categorie;
  const enregistrer = async () => {
    setEnCours(true);
    try {
      const client = await api<{ id: string }>("/api/clients", {
        corps: {
          prenom: f.prenom, nom: f.nom, telephone: f.telephone, email: f.email.trim() || null,
          adresse: { adresse: f.adresse.trim(), ville: f.ville.trim(), codePostal: f.codePostal.trim() || null },
          vehicule: { categorie, modele: f.modele.trim() || null },
        },
      });
      cree(client.id);
    } catch (e) {
      avertir("Client non enregistré", e instanceof Error ? e.message : undefined);
      setEnCours(false);
    }
  };
  return (
    <Page barre={<Barre titre="Nouveau client" />} pied={<><Bouton enCours={enCours} inactif={!complet} onPress={() => void enregistrer()}>Enregistrer et continuer</Bouton><Bouton genre="pale" onPress={annuler}>Retour à la recherche</Bouton></>}>
      <Carte style={{ gap: 14 }}>
        <Champ nom="Prénom" autoCapitalize="words" {...champ("prenom")} />
        <Champ nom="Nom" autoCapitalize="words" {...champ("nom")} />
        <Champ nom="Téléphone" keyboardType="phone-pad" {...champ("telephone")} />
        <Champ nom="E-mail (facultatif)" keyboardType="email-address" autoCapitalize="none" {...champ("email")} />
      </Carte>
      <Carte style={{ gap: 14 }}>
        <Champ nom="Adresse de la prestation" {...champ("adresse")} />
        <Champ nom="Code postal" keyboardType="number-pad" maxLength={5} {...champ("codePostal")} />
        <Champ nom="Ville" {...champ("ville")} />
      </Carte>
      <Carte style={{ gap: 14 }}>
        <T poids="demi" taille={14}>Catégorie du véhicule</T>
        <Puces>{CATEGORIES.map((k) => <Puce key={k.valeur} actif={categorie === k.valeur} onPress={() => setCategorie(k.valeur)}>{k.libelle}</Puce>)}</Puces>
        <Champ nom="Modèle (facultatif)" placeholder="Peugeot 208" {...champ("modele")} />
      </Carte>
    </Page>
  );
}

function Rdv({ clientId, jour }: { clientId: string; jour: string }) {
  const { donnees: client, erreur, recharger } = useRequete<FicheClient>(`/api/direction/clients/${clientId}`);
  const { donnees: catalogue, erreur: erreurCatalogue } = useRequete<Formules>("/api/direction/formules");
  const [choix, setChoix] = useState<{ vehicule?: string; adresse?: string; pack?: string }>({});
  const [creneau, setCreneau] = useState({ jour, heure: "" });
  const [notes, setNotes] = useState("");
  const [options, setOptions] = useState<Record<string, number>>({});
  const [prix, setPrix] = useState("");
  const [acompte, setAcompte] = useState(true);
  const [enCours, setEnCours] = useState(false);
  if (!client || !catalogue) return <Page barre={<Barre titre="Nouveau rendez-vous" />}><Etat erreur={erreur ?? erreurCatalogue} vide reessayer={() => void recharger()} /></Page>;

  const vehicule = client.vehicules.find((v) => v.id === choix.vehicule) ?? client.vehicules[0];
  const adresse = client.adresses.find((a) => a.id === choix.adresse) ?? client.adresses[0];
  const formules = formulesPour(catalogue, vehicule?.categorie);
  const pack = formules.find((p) => p.id === choix.pack);
  const prixOptions = arrondi(totalOptions(catalogue.options, options));
  // Ce que le client paiera, promotion en cours comprise.
  const calcule = pack ? arrondi((pack.tarif.prixPromo ?? pack.tarif.prix) + prixOptions) : 0;
  const exact = prix.trim() ? nombre(prix) : null;
  const erreurPrix = prix.trim() && (exact == null || exact < 0) ? "Ce prix n'est pas valable." : exact != null && exact < prixOptions ? `Au moins ${euros(prixOptions)}, pour couvrir les options.` : null;
  const total = exact == null ? calcule : arrondi(exact);

  const creer = async () => {
    if (!pack || !vehicule || !adresse || erreurPrix) return;
    if (!(await confirmer("Créer le rendez-vous ?", `${client.nom}, ${jourLong(midi(creneau.jour)).toLowerCase()} à ${creneau.heure}, pour ${euros(total)}. Le client reçoit une confirmation par SMS et e-mail.`, "Créer"))) return;
    setEnCours(true);
    try {
      const rdv = await api<{ id: string }>("/api/rendez-vous", {
        corps: { clientId, vehiculeId: vehicule.id, adresseId: adresse.id, packId: pack.id, dateHeure: `${creneau.jour}T${creneau.heure}`, notes: notes.trim() || null, source: "TELEPHONE", optionIds: optionIds(options), prixNegocie: exact, prixAttendu: total, acompte: acompte ? null : 0 },
      });
      router.replace(`/direction/rdv/${rdv.id}`);
    } catch (e) {
      avertir("Rendez-vous non créé", e instanceof Error ? e.message : undefined);
      setEnCours(false);
    }
  };

  return (
    <Page barre={<Barre titre="Nouveau rendez-vous" />} pied={<>{pack && <Info nom="Le client paie" valeur={euros(total)} />}<Bouton enCours={enCours} inactif={!pack || !creneau.heure || !adresse || !!erreurPrix} onPress={() => void creer()}>Créer le rendez-vous</Bouton></>}>
      <View style={{ paddingHorizontal: 4 }}><T poids="gras" taille={28}>{client.nom}</T></View>
      {(!vehicule || !adresse) && <Encart ton="jaune">{`Il manque ${!vehicule ? "un véhicule" : "une adresse"} sur la fiche de ce client : complétez-la dans le back-office.`}</Encart>}
      {client.vehicules.length > 0 && <Rubrique>Véhicule</Rubrique>}
      <Puces>{client.vehicules.map((v) => <Puce key={v.id} actif={v.id === vehicule?.id} onPress={() => setChoix((p) => ({ ...p, vehicule: v.id }))}>{[v.nom ?? v.categorie.toLowerCase(), v.immatriculation].filter(Boolean).join(" · ")}</Puce>)}</Puces>
      {client.adresses.length > 0 && <Rubrique>Adresse</Rubrique>}
      <Puces>{client.adresses.map((a) => <Puce key={a.id} actif={a.id === adresse?.id} onPress={() => setChoix((p) => ({ ...p, adresse: a.id }))}>{`${a.adresse}, ${a.ville}`}</Puce>)}</Puces>
      <Rubrique>Formule</Rubrique>
      {formules.length === 0 ? <Vide>Aucune formule tarifée pour ce véhicule.</Vide> : <ChoixFormule formules={formules} valeur={choix.pack ?? ""} onChange={(id) => setChoix((x) => ({ ...x, pack: id }))} />}
      {pack && (
        <>
          <ChoixOptions options={catalogue.options} valeur={options} onChange={setOptions} />
          <Bloc titre="Prix">
            {pack.tarif.prixPromo != null && exact == null && <Info nom={pack.tarif.promotion ?? "Promotion"} valeur={`− ${euros(arrondi(pack.tarif.prix - pack.tarif.prixPromo))}`} />}
            <Champ nom="Prix exact, en euros (facultatif)" placeholder={enTexte(calcule)} keyboardType="decimal-pad" value={prix} onChangeText={setPrix} />
            <T taille={14} couleur={erreurPrix ? c.rouge : c.gris}>{erreurPrix ?? (exact != null ? "C'est ce prix que le client paiera." : "Vide : le prix affiché s'applique. Le déplacement n'est pas compté, ajoutez-le ici si besoin.")}</T>
            <Bascule titre="Acompte de 10 %" detail={acompte ? `${euros(arrondi(total * 0.1))}, le reste à l'intervention.` : "Tout se règle à l'intervention."} valeur={acompte} onChange={setAcompte} />
          </Bloc>
        </>
      )}
      <Rubrique>Date et heure</Rubrique>
      <ChoixCreneau valeur={creneau} onChange={setCreneau} />
      <Champ nom="Notes (facultatif)" value={notes} onChangeText={setNotes} multiline maxLength={500} />
    </Page>
  );
}
