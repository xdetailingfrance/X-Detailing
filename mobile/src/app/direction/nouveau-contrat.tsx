import { router } from "expo-router";
import Briefcase from "lucide-react-native/icons/briefcase";
import Plus from "lucide-react-native/icons/plus";
import { useState } from "react";
import { avertir, confirmer } from "@/lib/actions";
import { api, ErreurApi } from "@/lib/api";
import { cleJour, jourLong, midi } from "@/lib/format";
import { useRequete } from "@/lib/requete";
import { c } from "@/lib/theme";
import { Barre, Bouton, Champ, Choix, Encart, Etat, Ligne, Liste, Page, Puce, Puces, T, Vide } from "@/ui/base";
import { ChoixJour } from "@/ui/ChoixCreneau";
import { Bascule, Bloc, nombre } from "@/ui/formulaire";
import type { Formules } from "./nouveau-devis";

type Societe = { id: string; nom: string; contrat: object | null };

export default function NouveauContrat() {
  const [societe, setSociete] = useState<Societe | null>(null);
  const [creation, setCreation] = useState(false);
  if (societe) return <Contrat societe={societe} />;
  if (creation) return <NouvelleSociete annuler={() => setCreation(false)} creee={setSociete} />;
  return <ChoixSociete choisir={setSociete} creer={() => setCreation(true)} />;
}

function ChoixSociete({ choisir, creer }: { choisir: (s: Societe) => void; creer: () => void }) {
  const { donnees, erreur, recharger } = useRequete<{ entreprises: Societe[] }>("/api/direction/contrats");
  return (
    <Page barre={<Barre titre="Nouveau contrat" />}>
      <T poids="gras" taille={28}>Avec quelle société ?</T>
      <Liste>{[<Ligne key="n" icone={Plus} titre="Nouvelle société" detail="Retrouvée par son SIRET" onPress={creer} />]}</Liste>
      <Etat erreur={erreur} vide={!donnees} reessayer={() => void recharger()} />
      {donnees?.entreprises.length === 0 && <Vide>Aucune société pour le moment.</Vide>}
      {!!donnees?.entreprises.length && <Liste>{donnees.entreprises.map((e) => <Ligne key={e.id} icone={Briefcase} titre={e.nom} detail={e.contrat ? "Remplacera son contrat actuel" : "Sans contrat"} onPress={() => choisir(e)} />)}</Liste>}
    </Page>
  );
}

type Registre = Partial<Record<"raisonSociale" | "siren" | "formeJuridique" | "codeNaf" | "libelleNaf" | "adresse" | "codePostal" | "ville", string | null>>;

function NouvelleSociete({ annuler, creee }: { annuler: () => void; creee: (s: Societe) => void }) {
  const [siret, setSiret] = useState("");
  const [fiche, setFiche] = useState<Registre | null>(null);
  const [f, setF] = useState({ nom: "", responsable: "", email: "", telephone: "" });
  const [inconnue, setInconnue] = useState(false);
  const [enCours, setEnCours] = useState(false);
  const champ = (cle: keyof typeof f) => ({ value: f[cle], onChangeText: (t: string) => setF((p) => ({ ...p, [cle]: t })) });

  const chercher = async () => {
    setEnCours(true);
    try {
      const r = await api<Registre>(`/api/siret/${siret}`);
      setFiche(r);
      setInconnue(false);
      setF((p) => ({ ...p, nom: r.raisonSociale ?? "" }));
    } catch (e) {
      // Absente du registre : on saisit à la main plutôt que de la refuser.
      if (e instanceof ErreurApi && e.statut === 404) {
        setFiche({});
        setInconnue(true);
      } else avertir("Recherche impossible", e instanceof Error ? e.message : undefined);
    }
    setEnCours(false);
  };
  const creer = async () => {
    setEnCours(true);
    try {
      const r = await api<{ id: string }>("/api/entreprises", {
        corps: {
          siret, raisonSociale: f.nom.trim(), siren: fiche?.siren ?? null, formeJuridique: fiche?.formeJuridique ?? null, codeNaf: fiche?.codeNaf ?? null, libelleNaf: fiche?.libelleNaf ?? null,
          adresseSiege: fiche?.adresse ?? null, codePostalSiege: fiche?.codePostal ?? null, villeSiege: fiche?.ville ?? null,
          emailFacturation: f.email.trim() || null, telephone: f.telephone.trim() || null, responsable: f.responsable.trim() || null, statut: "EN_ATTENTE",
        },
      });
      creee({ id: r.id, nom: f.nom.trim(), contrat: null });
    } catch (e) {
      avertir("Société non enregistrée", e instanceof Error ? e.message : undefined);
      setEnCours(false);
    }
  };

  return (
    <Page
      barre={<Barre titre="Nouvelle société" retour={annuler} />}
      pied={fiche ? <Bouton enCours={enCours} inactif={f.nom.trim().length < 2} onPress={() => void creer()}>Enregistrer et continuer</Bouton> : <Bouton enCours={enCours} inactif={siret.length !== 14} onPress={() => void chercher()}>Chercher au registre</Bouton>}
    >
      <Champ nom="SIRET" placeholder="14 chiffres" keyboardType="number-pad" value={siret} onChangeText={(t) => { setSiret(t.replace(/\D/g, "").slice(0, 14)); setFiche(null); }} />
      {fiche && (
        <>
          {inconnue && <Encart ton="jaune">Société absente du registre. Vérifiez le numéro, ou complétez à la main.</Encart>}
          {fiche.adresse && <T couleur={c.gris}>{[fiche.adresse, fiche.codePostal && !fiche.adresse.includes(fiche.codePostal) && `${fiche.codePostal} ${fiche.ville ?? ""}`.trim(), fiche.libelleNaf].filter(Boolean).join("\n")}</T>}
          <Champ nom="Raison sociale" {...champ("nom")} />
          <Champ nom="Responsable" autoCapitalize="words" {...champ("responsable")} />
          <Champ nom="E-mail de facturation" keyboardType="email-address" autoCapitalize="none" autoCorrect={false} {...champ("email")} />
          <Champ nom="Téléphone" keyboardType="phone-pad" {...champ("telephone")} />
        </>
      )}
    </Page>
  );
}

const DUREES = [["3", "3 mois"], ["6", "6 mois"], ["12", "1 an"], ["24", "2 ans"], ["36", "3 ans"], ["", "Sans engagement"]] as const;
const ETATS = [{ valeur: "EN_TEST", libelle: "Essai" }, { valeur: "ENVOYE", libelle: "À signer" }, { valeur: "BROUILLON", libelle: "Brouillon" }] as const;
const CE_QUI_SE_PASSE = {
  EN_TEST: "La société peut réserver dès que son espace est ouvert.",
  ENVOYE: "Le contrat attend la signature dans l'Espace Pro de la société.",
  BROUILLON: "Vous seul le voyez.",
};

function Contrat({ societe }: { societe: Societe }) {
  const { donnees: catalogue, erreur, recharger } = useRequete<Formules>("/api/direction/formules");
  const [debut, setDebut] = useState(cleJour());
  const [dureeMois, setDureeMois] = useState("12");
  const [reconduction, setReconduction] = useState(true);
  const [exclusif, setExclusif] = useState(false);
  const [volume, setVolume] = useState("");
  const [etat, setEtat] = useState<(typeof ETATS)[number]["valeur"]>("EN_TEST");
  const [prix, setPrix] = useState<Record<string, string>>({});
  const [enCours, setEnCours] = useState(false);
  const [cree, setCree] = useState<string | null>(null);
  if (!catalogue) return <Page barre={<Barre titre="Nouveau contrat" />}><Etat erreur={erreur} vide reessayer={() => void recharger()} /></Page>;

  const saisis = catalogue.formules.filter((p) => (prix[p.id] ?? "").trim());
  const tarifs = saisis.map((p) => ({ packId: p.id, categorie: null, prixHt: nombre(prix[p.id]!), dureeMinutes: p.dureeMinutes }));
  const prixFaux = tarifs.some((t) => t.prixHt == null || t.prixHt <= 0);
  const vol = volume.trim() ? nombre(volume) : null;
  // Sans prix saisi, la nouvelle version reprend ceux du contrat précédent.
  const valable = !prixFaux && (tarifs.length > 0 || !!societe.contrat) && (!volume.trim() || (vol != null && vol > 0 && Number.isInteger(vol)));

  const creer = async () => {
    if (!(await confirmer("Créer ce contrat ?", `${societe.nom}, à partir du ${jourLong(midi(debut)).toLowerCase()}. ${CE_QUI_SE_PASSE[etat]}`, "Créer"))) return;
    setEnCours(true);
    try {
      let id = cree;
      if (!id) {
        id = (await api<{ id: string }>("/api/contrats", {
          corps: { entrepriseId: societe.id, dateDebut: debut, dureeMois: dureeMois ? Number(dureeMois) : null, tacitReconduction: !!dureeMois && reconduction, exclusivite: !!dureeMois && exclusif, volumeMensuel: vol, statut: etat },
        })).id;
        setCree(id);
      }
      if (tarifs.length) await api(`/api/contrats/${id}/grille`, { methode: "PUT", corps: { tarifs } });
      router.back();
    } catch (e) {
      avertir("Contrat non terminé", e instanceof Error ? e.message : undefined);
      setEnCours(false);
    }
  };

  return (
    <Page barre={<Barre titre="Nouveau contrat" />} pied={<Bouton inactif={!valable} enCours={enCours} onPress={() => void creer()}>{cree ? "Réessayer" : "Créer le contrat"}</Bouton>}>
      <T poids="gras" taille={28}>{societe.nom}</T>
      <Bloc titre="Début"><ChoixJour jour={debut} onChange={setDebut} /></Bloc>
      <Bloc titre="Engagement">
        <Puces>{DUREES.map(([v, l]) => <Puce key={l} actif={dureeMois === v} onPress={() => setDureeMois(v)}>{l}</Puce>)}</Puces>
        {!!dureeMois && <Bascule titre="Renouvellement automatique" detail="Préavis de 30 jours." valeur={reconduction} onChange={setReconduction} />}
        {!!dureeMois && <Bascule titre="Exclusivité" detail="La société ne fait appel qu'à X Detailing." valeur={exclusif} onChange={setExclusif} />}
        <Champ nom="Véhicules par mois (facultatif)" keyboardType="number-pad" value={volume} onChangeText={setVolume} />
      </Bloc>
      <Bloc titre="Prix par véhicule, hors taxes" detail={societe.contrat ? "Laissez vide pour garder les prix actuels. Si vous en saisissez un, remplissez tous ceux qui restent valables." : "Remplissez seulement les formules que cette société peut réserver."}>
        {catalogue.formules.map((p) => <Champ key={p.id} nom={p.nom.trim()} placeholder="Non proposée" keyboardType="decimal-pad" value={prix[p.id] ?? ""} onChangeText={(t) => setPrix((x) => ({ ...x, [p.id]: t }))} />)}
      </Bloc>
      <Bloc titre="Mise en route">
        <Choix valeur={etat} onChange={setEtat} options={[...ETATS]} />
        <T taille={14} couleur={c.gris}>{CE_QUI_SE_PASSE[etat]}</T>
      </Bloc>
      <Encart>Le reste suit vos conditions habituelles : TVA 20 %, paiement à 30 jours, réservation 24 h à l&apos;avance, annulation sans frais jusqu&apos;à 12 h avant. Un prix par catégorie de véhicule ou une clause particulière se règlent sur le site.</Encart>
    </Page>
  );
}
