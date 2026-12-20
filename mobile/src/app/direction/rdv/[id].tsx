import { router, useLocalSearchParams } from "expo-router";
import CalendarDays from "lucide-react-native/icons/calendar-days";
import Mail from "lucide-react-native/icons/mail";
import MapPin from "lucide-react-native/icons/map-pin";
import MessageSquare from "lucide-react-native/icons/message-square";
import Phone from "lucide-react-native/icons/phone";
import User from "lucide-react-native/icons/user";
import Users from "lucide-react-native/icons/users";
import { useState } from "react";
import { Image } from "expo-image";
import { ScrollView, View } from "react-native";
import { appeler, avertir, confirmer, ecrireMail, ecrireSms, itineraire } from "@/lib/actions";
import { api, ErreurApi } from "@/lib/api";
import { cleJour, dateCourte, duree, euros, finDe, heure, jourLong, pluriel } from "@/lib/format";
import { useRequete } from "@/lib/requete";
import { usePermission } from "@/lib/session";
import { c, rayon } from "@/lib/theme";
import { CATEGORIES, type Dossier, type Photo } from "@/lib/types";
import { Barre, Bouton, Carte, Champ, Encart, Etat, Info, Ligne, Liste, Page, Pastille, Rubrique, T, Touche } from "@/ui/base";
import { ChoixCreneau } from "@/ui/ChoixCreneau";
import { PastilleStatut } from "@/ui/rdv";
import { sourcePhoto, useEntetes, Visionneuse } from "@/ui/Visionneuse";

type DossierDirection = Dossier & { nbPassages: number; photosVisibles: boolean; historique: { horodatage: string; libelle: string }[] };
type Candidat = { operateurId: string; distanceKm: number; etaMinutes: number };

export default function DetailRdv() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { donnees: rdv, erreur, chargement, recharger } = useRequete<DossierDirection>(`/api/direction/rendez-vous/${id}`);
  const { donnees: equipe } = useRequete<{ operateurs: { id: string; prenom: string }[] }>("/api/direction/planning?jours=1");
  const [mode, setMode] = useState<"lecture" | "reporter" | "annuler" | "affecter">("lecture");
  const [enCours, setEnCours] = useState(false);
  const [creneau, setCreneau] = useState({ jour: "", heure: "" });
  const [motif, setMotif] = useState("");
  const [candidats, setCandidats] = useState<Candidat[] | null>(null);
  const voirClients = usePermission("clients");

  const executer = async (tache: () => Promise<unknown>) => {
    if (enCours) return;
    setEnCours(true);
    try {
      await tache();
      // Relu avant de revenir au dossier, pour ne jamais y montrer l'ancien état.
      await recharger();
      setMode("lecture");
    } catch (e) {
      avertir("Action impossible", e instanceof Error ? e.message : "Réessayez.");
      await recharger();
    } finally {
      setEnCours(false);
    }
  };
  const modifier = (corps: object) => api(`/api/rendez-vous/${id}`, { methode: "PATCH", corps });

  const reporter = () =>
    executer(async () => {
      try {
        await modifier(creneau);
      } catch (e) {
        // Chevauchement ou date passée : le serveur laisse la direction
        // passer outre, mais seulement en connaissance de cause.
        if (!(e instanceof ErreurApi && e.corps.forcable)) throw e;
        if (await confirmer("Créneau à vérifier", e.message, "Reporter quand même", true)) await modifier({ ...creneau, forcer: true });
      }
    });
  const annuler = async () => {
    const avoir = rdv?.numeroFacture ? " Un avoir sera émis sur la facture." : "";
    if (await confirmer("Annuler ce rendez-vous ?", `Le client sera prévenu par SMS et e-mail.${avoir}`, "Annuler le rendez-vous", true))
      await executer(() => modifier({ statut: "ANNULE", motif: motif.trim() }));
  };
  const chercher = async () => {
    setMode("affecter");
    setCandidats(null);
    try {
      setCandidats((await api<{ candidats: Candidat[] }>(`/api/rendez-vous/${id}/affectation`, { methode: "POST", corps: {} })).candidats);
    } catch {
      // Adresse non reconnue : le choix à la main reste possible.
      setCandidats([]);
    }
  };

  if (!rdv) return <Page barre={<Barre titre="Rendez-vous" />}><Etat erreur={erreur} vide reessayer={() => void recharger()} /></Page>;

  const modifiable = rdv.statut === "EN_ATTENTE" || rdv.statut === "CONFIRME";
  const commence = !modifiable && rdv.statut !== "ANNULE" && rdv.statut !== "TERMINE";
  const pied =
    mode === "reporter" ? (
      <View style={{ flexDirection: "row", gap: 12 }}>
        <Bouton genre="pale" style={{ flex: 1 }} onPress={() => setMode("lecture")}>Retour</Bouton>
        <Bouton style={{ flex: 1 }} enCours={enCours} inactif={!creneau.heure} onPress={() => void reporter()}>Reporter</Bouton>
      </View>
    ) : mode === "annuler" ? (
      <View style={{ flexDirection: "row", gap: 12 }}>
        <Bouton genre="pale" style={{ flex: 1 }} onPress={() => setMode("lecture")}>Retour</Bouton>
        <Bouton genre="danger" style={{ flex: 1 }} enCours={enCours} onPress={() => void annuler()}>Annuler le RDV</Bouton>
      </View>
    ) : mode === "affecter" ? (
      <Bouton genre="pale" onPress={() => setMode("lecture")}>Retour</Bouton>
    ) : modifiable ? (
      <>
        {rdv.statut === "EN_ATTENTE" && rdv.operateur && <Bouton enCours={enCours} onPress={() => void executer(() => modifier({ statut: "CONFIRME" }))}>Confirmer</Bouton>}
        {!rdv.operateur && <Bouton enCours={enCours} onPress={() => void chercher()}>Choisir un opérateur</Bouton>}
        <View style={{ flexDirection: "row", gap: 12 }}>
          <Bouton genre="pale" style={{ flex: 1 }} onPress={() => { setCreneau({ jour: cleJour(rdv.dateHeure), heure: "" }); setMode("reporter"); }}>Reporter</Bouton>
          <Bouton genre="pale" style={{ flex: 1 }} onPress={() => setMode("annuler")}>Annuler</Bouton>
        </View>
      </>
    ) : undefined;

  const resume = (
    <View style={{ gap: 4 }}>
      <T poids="gras" taille={28}>{rdv.client}</T>
      <T couleur={c.gris} taille={16}>{rdv.prestation}</T>
      <View style={{ flexDirection: "row", gap: 8, marginTop: 4 }}>
        <PastilleStatut statut={rdv.statut} />
        {rdv.pro ? <Pastille ton="orange">Pro</Pastille> : rdv.paiementConfirmeAt ? <Pastille ton="vert">Payée</Pastille> : <Pastille ton="jaune">Solde dû</Pastille>}
      </View>
    </View>
  );

  if (mode === "reporter")
    return (
      <Page pied={pied} barre={<Barre titre="Reporter" />}>
        {resume}
        <Encart>{`Actuellement ${jourLong(rdv.dateHeure).toLowerCase()} à ${heure(rdv.dateHeure)}. Le client sera prévenu par SMS et e-mail.`}</Encart>
        <ChoixCreneau valeur={creneau} onChange={setCreneau} />
      </Page>
    );
  if (mode === "annuler")
    return (
      <Page pied={pied} barre={<Barre titre="Annuler" />}>
        {resume}
        <Champ nom="Motif (repris dans l'e-mail au client)" value={motif} onChangeText={setMotif} multiline maxLength={300} />
      </Page>
    );
  if (mode === "affecter") {
    const classes = candidats?.map((k) => ({ ...k, prenom: equipe?.operateurs.find((o) => o.id === k.operateurId)?.prenom })).filter((k) => k.prenom) ?? [];
    const autres = equipe?.operateurs.filter((o) => !classes.some((k) => k.operateurId === o.id)) ?? [];
    const choisir = (operateurId: string) => void executer(() => modifier({ operateurId }));
    return (
      <Page pied={pied} barre={<Barre titre="Choisir un opérateur" />}>
        {resume}
        {!candidats ? <Etat erreur={null} vide reessayer={() => {}} /> : (
          <>
            {classes.length > 0 && <Rubrique>Disponibles, du mieux placé au plus loin</Rubrique>}
            {classes.length > 0 && <Liste>{classes.map((k) => <Ligne key={k.operateurId} icone={User} titre={k.prenom!} detail={`${Math.round(k.distanceKm)} km · environ ${Math.round(k.etaMinutes)} min`} onPress={() => choisir(k.operateurId)} />)}</Liste>}
            {autres.length > 0 && <Rubrique>Autres opérateurs</Rubrique>}
            {autres.length > 0 && <Liste>{autres.map((o) => <Ligne key={o.id} icone={User} ton="gris" titre={o.prenom} detail="Disponibilité à vérifier" onPress={() => choisir(o.id)} />)}</Liste>}
          </>
        )}
      </Page>
    );
  }

  return (
    <Page pied={pied} rafraichir={() => void recharger()} enCours={chargement} barre={<Barre titre={rdv.numeroFacture ?? "Rendez-vous"} />}>
      {erreur && <Etat erreur={erreur} vide={false} reessayer={() => void recharger()} />}
      {resume}
      {commence && <Encart>La prestation est commencée : elle se pilote depuis l&apos;espace opérateur.</Encart>}
      <Rubrique>Rendez-vous</Rubrique>
      <Liste>
        {[
          <Ligne key="d" icone={CalendarDays} titre={jourLong(rdv.dateHeure)} detail={`${heure(rdv.dateHeure)} à ${finDe(rdv.dateHeure, rdv.dureeMinutes)} · ${duree(rdv.dureeMinutes)}`} />,
          <View key="v" style={{ padding: 16, gap: 10 }}>
            <Info nom="Véhicule" valeur={[rdv.vehicule, rdv.immatriculation].filter(Boolean).join(" · ") || CATEGORIES.find((k) => k.valeur === rdv.categorie)?.libelle || "Non précisé"} />
            <Info nom="Opérateur" valeur={rdv.operateur?.prenom ?? "À affecter"} />
            {rdv.notes && <T>{rdv.notes}</T>}
          </View>,
          <Ligne key="a" icone={MapPin} titre={rdv.adresse.adresse} detail={[rdv.adresse.codePostal, rdv.adresse.ville].filter(Boolean).join(" ")} onPress={() => void itineraire(rdv.adresse)} />,
        ]}
      </Liste>
      {modifiable && rdv.operateur && <Bouton genre="pale" onPress={() => void chercher()}>Changer d&apos;opérateur</Bouton>}
      <Rubrique>Client</Rubrique>
      <Liste>
        {[
          <Ligne key="c" icone={Users} titre={rdv.client} detail={`${pluriel(rdv.nbPassages, "prestation")} terminée${rdv.nbPassages > 1 ? "s" : ""}`} onPress={voirClients ? () => router.push(`/direction/client/${rdv.clientId}`) : undefined} />,
          <Ligne key="t" icone={Phone} titre={rdv.contact.telephone} detail="Appeler" onPress={() => void appeler(rdv.contact.telephone)} />,
          <Ligne key="s" icone={MessageSquare} titre="Écrire un SMS" detail="Depuis votre téléphone" onPress={() => void ecrireSms(rdv.contact.telephone)} />,
          rdv.contact.email && <Ligne key="m" icone={Mail} titre={rdv.contact.email} detail="Écrire un e-mail" onPress={() => void ecrireMail(rdv.contact.email!)} />,
        ]}
      </Liste>
      <Rubrique>Montant</Rubrique>
      <Carte style={{ gap: 10 }}>
        <Info nom="Total" valeur={euros(rdv.prixTotal)} />
        {rdv.ajustements.map((a, i) => <Info key={i} nom={`dont ${a.motif}`} valeur={euros(a.montant)} />)}
        {rdv.acompteRegle > 0 && <Info nom="Acompte payé en ligne" valeur={euros(rdv.acompteRegle)} />}
        {rdv.pro ? <Info nom="Règlement" valeur="Sur facture" /> : <Info nom="Reste à encaisser" valeur={euros(rdv.aEncaisser)} />}
      </Carte>
      {(rdv.photosAvant.length > 0 || rdv.photosApres.length > 0 || rdv.degats.length > 0) && (
        <>
          <Rubrique>Relevé</Rubrique>
          <Carte style={{ gap: 12 }}>
            {rdv.degats.length > 0 && <Info nom="Dégâts à l'arrivée" valeur={rdv.degats.join(", ")} />}
            <Bande titre="Avant" rdvId={id} etape="avant" photos={rdv.photosAvant} visibles={rdv.photosVisibles} />
            <Bande titre="Après" rdvId={id} etape="apres" photos={rdv.photosApres} visibles={rdv.photosVisibles} />
          </Carte>
        </>
      )}
      {rdv.historique.length > 0 && (
        <>
          <Rubrique>Historique</Rubrique>
          <Carte style={{ gap: 10 }}>
            {rdv.historique.slice(-12).reverse().map((h, i) => (
              <View key={i}>
                <T taille={14}>{h.libelle}</T>
                <T taille={13} couleur={c.gris}>{`${dateCourte(h.horodatage)} à ${heure(h.horodatage)}`}</T>
              </View>
            ))}
          </Carte>
        </>
      )}
    </Page>
  );
}

/** Les photos d'une étape, qu'on touche pour les voir en grand. */
function Bande({ titre, rdvId, etape, photos, visibles }: { titre: string; rdvId: string; etape: "avant" | "apres"; photos: Photo[]; visibles: boolean }) {
  const enTetes = useEntetes();
  const [ouverte, setOuverte] = useState<number | null>(null);
  const lisibles = visibles ? photos.filter((p) => p.disponible).map((p) => ({ libelle: p.libelle, chemin: `/api/photos/${rdvId}/${etape}/${p.cle}` })) : [];
  return (
    <View style={{ gap: 10 }}>
      <Info nom={titre} valeur={pluriel(photos.length, "photo")} />
      {ouverte !== null && <Visionneuse photos={lisibles} depart={ouverte} fermer={() => setOuverte(null)} />}
      {enTetes && lisibles.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
          {lisibles.map((p, i) => (
            <Touche key={p.chemin} onPress={() => setOuverte(i)} accessibilityLabel={`${titre}, ${p.libelle} : agrandir`} style={{ gap: 4, width: 150 }}>
              <Image source={sourcePhoto(p.chemin, enTetes)} style={{ width: 150, height: 113, borderRadius: rayon.surface, backgroundColor: c.surface }} contentFit="cover" transition={150} />
              <T taille={13} couleur={c.gris} numberOfLines={1}>{p.libelle}</T>
            </Touche>
          ))}
        </ScrollView>
      )}
    </View>
  );
}
