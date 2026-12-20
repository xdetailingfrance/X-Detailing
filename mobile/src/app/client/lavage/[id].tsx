import { router, useLocalSearchParams } from "expo-router";
import CalendarPlus from "lucide-react-native/icons/calendar-plus";
import FileText from "lucide-react-native/icons/file-text";
import MapPin from "lucide-react-native/icons/map-pin";
import Phone from "lucide-react-native/icons/phone";
import { useEffect, useState } from "react";
import { Image } from "expo-image";
import { AppState, Linking, ScrollView, View } from "react-native";
import { ajouterAgenda } from "@/lib/agenda";
import { appeler, avertir, confirmer } from "@/lib/actions";
import { api, BASE } from "@/lib/api";
import { TELEPHONE } from "@/lib/contact";
import { cleJour, decalerJour, duree, euros, heure, jourLong } from "@/lib/format";
import { ouvrirPaiement } from "@/lib/paiement";
import { ouvrirPdf } from "@/lib/pdf";
import { useRequete } from "@/lib/requete";
import { c, rayon } from "@/lib/theme";
import { CATEGORIES, type DetailLavage, type PhotoLavage } from "@/lib/types";
import { Barre, Bouton, Carte, Encart, Etat, Info, Page, T, Titre, Touche } from "@/ui/base";
import { Comparateur, Etoiles, Succes, vueComparable } from "@/ui/client";
import { Visionneuse } from "@/ui/Visionneuse";
import { PastilleLavage, refaireLavage } from "@/ui/Lavages";
import { ProposerNotifications } from "@/ui/Notifications";
import { Rappel } from "@/ui/Rappel";
import { photoFormule } from "@/ui/photos-maison";

export default function Lavage() {
  const { id, nouveau } = useLocalSearchParams<{ id: string; nouveau?: string }>();
  const { donnees: d, erreur, chargement, recharger } = useRequete<DetailLavage>(`/api/client/reservations/${encodeURIComponent(id)}`);
  const [enCours, setEnCours] = useState<"payer" | "annuler" | "facture" | null>(null);

  // Retour de la page de paiement : l'acompte est relu.
  useEffect(() => {
    const ecoute = AppState.addEventListener("change", (etat) => etat === "active" && void recharger());
    return () => ecoute.remove();
  }, [recharger]);
  // Tout juste payé : la confirmation de Stripe peut suivre de quelques secondes.
  const attend = !!nouveau && !!d?.acompteAPayer;
  const cherche = !!d?.reponseAvant;
  useEffect(() => {
    if (!attend && !cherche) return;
    const t = setInterval(() => void recharger(), attend ? 4000 : 10000);
    return () => clearInterval(t);
  }, [attend, cherche, recharger]);

  const executer = async (quoi: NonNullable<typeof enCours>, titre: string, action: () => Promise<void>) => {
    setEnCours(quoi);
    try {
      await action();
    } catch (e) {
      avertir(titre, e instanceof Error ? e.message : undefined);
    } finally {
      setEnCours(null);
    }
  };
  const payer = () =>
    executer("payer", "Paiement impossible", async () => {
      const { url } = await api<{ url: string | null }>(`/api/client/reservations/${id}/paiement`, { methode: "POST" });
      if (url) await ouvrirPaiement(url);
      await recharger();
    });
  const annuler = async () => {
    if (!(await confirmer("Annuler la réservation ?", "Le créneau sera libéré. Rien n'a été débité.", "Annuler la réservation", true))) return;
    await executer("annuler", "Annulation impossible", async () => {
      await api(`/api/client/reservations/${id}`, { methode: "DELETE" });
      router.replace("/client");
    });
  };

  if (nouveau && d && !d.acompteAPayer && d.statut !== "ANNULE") return d.reponseAvant ? <Envoyee d={d} limite={d.reponseAvant} /> : <Reserve d={d} />;

  const comparaison = d && vueComparable(d.photosAvant, d.photosApres);
  const pied = d?.acompteAPayer ? (
    <>
      <Bouton enCours={enCours === "payer"} onPress={() => void payer()}>{`Bloquer l'acompte · ${euros(d.acompte)}`}</Bouton>
      <Bouton genre="pale" enCours={enCours === "annuler"} onPress={() => void annuler()}>Annuler la réservation</Bouton>
    </>
  ) : d?.reponseAvant ? (
    <Bouton genre="pale" enCours={enCours === "annuler"} onPress={() => void annuler()}>Annuler ma demande</Bouton>
  ) : d?.suivi ? (
    <Bouton icone={MapPin} onPress={() => router.push(`/client/suivi/${d.id}`)}>{d.statut === "EN_ROUTE" ? "Suivre mon opérateur" : "Suivre ma prestation"}</Bouton>
  ) : d && (d.statut === "TERMINE" || d.statut === "ANNULE") ? (
    <Bouton onPress={() => refaireLavage(d, [d.adresse.adresse, [d.adresse.codePostal, d.adresse.ville].filter(Boolean).join(" ")].join(", "))}>Réserver à nouveau</Bouton>
  ) : undefined;

  return (
    <Page barre={<Barre titre="Votre lavage" retour={nouveau ? () => router.dismissTo("/client") : undefined} />} pied={pied} rafraichir={() => void recharger()} enCours={chargement}>
      <Etat erreur={erreur} vide={!d} reessayer={() => void recharger()} />
      {d && (
        <>
          <Image {...photoFormule(d.prestation)} style={{ width: "100%", height: 180, borderRadius: rayon.photo, backgroundColor: c.surface }} contentFit="cover" />
          <View style={{ gap: 4 }}>
            <View style={{ marginBottom: 6 }}><PastilleLavage lavage={d} /></View>
            <T poids="gras" taille={32}>{jourLong(d.dateHeure)}</T>
            <T poids="demi" taille={17}>{`${heure(d.dateHeure)} · environ ${duree(d.dureeMinutes)}`}</T>
            {d.operateur ? <T couleur={c.gris}>{`Avec ${d.operateur}`}</T> : d.statut === "CONFIRME" && <T couleur={c.gris}>Votre laveur est en cours d&apos;attribution.</T>}
          </View>
          {d.acompteAPayer && <Encart ton="orange">Votre créneau est gardé 30 minutes. L&apos;acompte est bloqué sur votre carte, et débité seulement quand un laveur accepte.</Encart>}
          {d.reponseAvant && <Encart>{`On cherche votre laveur. Réponse au plus tard ${avant(d.reponseAvant)}. L'acompte de ${euros(d.acompte)} est bloqué, pas débité.`}</Encart>}
          {d.acompteRendu && <Encart>Cette demande n&apos;a pas abouti. L&apos;acompte n&apos;a pas été débité.</Encart>}
          <View style={{ gap: 12, borderTopWidth: 1, borderColor: c.trait, paddingTop: 16 }}>
            <Info nom="Formule" valeur={d.prestation} />
            {d.options.length > 0 && <Info nom="Options" valeur={d.options.join("\n")} />}
            <Info nom="Véhicule" valeur={[d.vehicule ?? CATEGORIES.find((k) => k.valeur === d.categorie)?.libelle, d.immatriculation].filter(Boolean).join(" · ")} />
            <Info nom="Adresse" valeur={`${d.adresse.adresse}\n${[d.adresse.codePostal, d.adresse.ville].filter(Boolean).join(" ")}`} />
          </View>
          <View style={{ gap: 12, borderTopWidth: 1, borderColor: c.trait, paddingTop: 16 }}>
            <Info nom="Total" valeur={euros(d.prixTotal)} />
            {d.fraisDeplacement > 0 && <Info nom="Dont déplacement" valeur={euros(d.fraisDeplacement)} />}
            {d.acompteRegle > 0 && <Info nom="Acompte payé" valeur={euros(d.acompteRegle)} />}
            {d.statut !== "ANNULE" && <Info nom="Reste à payer" valeur={euros(d.resteAPayer)} />}
          </View>
          {!d.acompteAPayer && d.statut === "CONFIRME" && <AjouterAgenda d={d} />}
          {d.facture && (
            <Bouton genre="pale" icone={FileText} enCours={enCours === "facture"} onPress={() => void executer("facture", "Facture indisponible", () => ouvrirPdf(d.facture!, `Facture ${d.numeroFacture}`))}>{`Facture ${d.numeroFacture}`}</Bouton>
          )}
          {d.statut === "TERMINE" && <Avis key={d.id} id={d.id} note={d.note} lien={d.avisGoogle} />}
          {comparaison && (
            <>
              <Titre>Avant / après</Titre>
              <Comparateur {...comparaison} />
            </>
          )}
          {d.statut === "TERMINE" && <Rappel />}
          <Galerie titre="Avant" photos={d.photosAvant} />
          <Galerie titre="Après" photos={d.photosApres} />
          {!d.acompteAPayer && !d.reponseAvant && d.statut !== "TERMINE" && d.statut !== "ANNULE" && (
            <Carte style={{ gap: 12 }}>
              <T couleur={c.gris}>{d.statut === "EN_ATTENTE" || d.statut === "CONFIRME" ? "Pour déplacer ou annuler ce rendez-vous, appelez-nous." : "Une question sur votre lavage ?"}</T>
              <Bouton genre="pale" icone={Phone} onPress={() => void appeler(TELEPHONE)}>Appeler X Detailing</Bouton>
            </Carte>
          )}
        </>
      )}
    </Page>
  );
}

/** Le lien Google suit toujours, bonne note ou non. */
function Avis({ id, note, lien }: { id: string; note: number | null; lien: string }) {
  const [donnee, setDonnee] = useState(note !== null);
  return (
    <Carte style={{ gap: 12 }}>
      <T poids="gras" taille={17} style={{ textAlign: "center" }}>{donnee ? "Merci pour votre note" : "Comment s'est passée la prestation ?"}</T>
      <Etoiles id={id} depart={note} surNote={() => setDonnee(true)} />
      {donnee && <Bouton genre="pale" onPress={() => void Linking.openURL(lien)}>Laisser un avis Google</Bouton>}
    </Carte>
  );
}

/** « aujourd'hui à 16h30 », « demain à 10h », sinon le jour en entier. */
function avant(date: string) {
  const jour = cleJour(date);
  const quand = jour === cleJour() ? "aujourd'hui" : jour === decalerJour(cleJour(), 1) ? "demain" : jourLong(date).toLowerCase();
  return `${quand} à ${heure(date)}`;
}

/** L'acompte est bloqué, la demande est chez les laveurs. L'écran suit la réponse. */
function Envoyee({ d, limite }: { d: DetailLavage; limite: string }) {
  return (
    <Page
      pied={
        <>
          <Bouton onPress={() => router.dismissTo("/client")}>Retour à l&apos;accueil</Bouton>
          <Bouton genre="pale" onPress={() => router.setParams({ nouveau: undefined })}>Voir ma demande</Bouton>
        </>
      }
    >
      <Succes titre="Demande envoyée" />
      <T couleur={c.gris} taille={16} style={{ textAlign: "center", paddingHorizontal: 20, lineHeight: 23 }}>{`${d.prestation} · ${jourLong(d.dateHeure)} à ${heure(d.dateHeure)}\n${d.adresse.adresse}, ${d.adresse.ville}`}</T>
      <Carte style={{ gap: 9, marginTop: 4 }}>
        <T poids="demi">{`Réponse au plus tard ${avant(limite)}`}</T>
        <T>{`Votre acompte de ${euros(d.acompte)} est bloqué, pas débité. Il le sera seulement si un laveur accepte.`}</T>
        <T couleur={c.gris}>Sans réponse à temps, tout s&apos;annule et vous ne payez rien.</T>
      </Carte>
      <ProposerNotifications />
    </Page>
  );
}

/** Le rappel part à 16 h UTC la veille (vercel.json) : trop tard, on ne l'annonce pas. */
function rappelPrevu(dateHeure: string) {
  return new Date() < new Date(`${decalerJour(cleJour(dateHeure), -1)}T16:00:00Z`);
}

function AjouterAgenda({ d }: { d: DetailLavage }) {
  const debut = new Date(d.dateHeure);
  const ajouter = () =>
    ajouterAgenda({ titre: `X Detailing · ${d.prestation.trim()}`, debut, fin: new Date(debut.getTime() + d.dureeMinutes * 60000), lieu: `${d.adresse.adresse}, ${d.adresse.ville}` })
      .catch((e) => avertir("Calendrier indisponible", e instanceof Error ? e.message : undefined));
  return <Bouton genre="pale" icone={CalendarPlus} onPress={() => void ajouter()}>Ajouter à mon calendrier</Bouton>;
}

function Reserve({ d }: { d: DetailLavage }) {
  return (
    <Page
      pied={
        <>
          <Bouton onPress={() => router.dismissTo("/client")}>Retour à l&apos;accueil</Bouton>
          <Bouton genre="pale" onPress={() => router.setParams({ nouveau: undefined })}>Voir ma réservation</Bouton>
        </>
      }
    >
      <Succes titre="C'est réservé !" />
      <T couleur={c.gris} taille={16} style={{ textAlign: "center", paddingHorizontal: 20, lineHeight: 23 }}>{`${d.prestation} · ${jourLong(d.dateHeure)} à ${heure(d.dateHeure)}\n${d.adresse.adresse}, ${d.adresse.ville}`}</T>
      <Carte style={{ gap: 9, marginTop: 4 }}>
        {d.acompteRegle > 0 && <T>{`✓ Acompte de ${euros(d.acompteRegle)} payé`}</T>}
        <T>{`✓ Confirmation envoyée par ${d.confirmeParSms ? "SMS et e-mail" : "e-mail"}`}</T>
        {rappelPrevu(d.dateHeure) && <T>✓ Rappel par SMS la veille</T>}
        <T poids="gras" couleur={c.encre}>Le jour J, vous suivez le camion en direct.</T>
      </Carte>
      <AjouterAgenda d={d} />
      <ProposerNotifications />
    </Page>
  );
}

function Galerie({ titre, photos }: { titre: string; photos: PhotoLavage[] }) {
  const [ouverte, setOuverte] = useState<number | null>(null);
  if (photos.length === 0) return null;
  return (
    <>
      {ouverte !== null && <Visionneuse photos={photos} depart={ouverte} fermer={() => setOuverte(null)} />}
      <Titre>{titre}</Titre>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20 }} contentContainerStyle={{ gap: 10, paddingHorizontal: 20 }}>
        {photos.map((p, i) => (
          <Touche key={p.chemin} onPress={() => setOuverte(i)} style={{ gap: 6 }}>
            <Image source={{ uri: `${BASE}${p.chemin}` }} style={{ width: 220, height: 165, borderRadius: rayon.photo, backgroundColor: c.surface }} contentFit="cover" transition={200} accessibilityLabel={`${p.libelle}, ${titre.toLowerCase()}`} />
            <T taille={14} couleur={c.gris}>{p.libelle}</T>
          </Touche>
        ))}
      </ScrollView>
    </>
  );
}
