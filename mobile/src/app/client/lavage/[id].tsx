import { router, useLocalSearchParams } from "expo-router";
import FileText from "lucide-react-native/icons/file-text";
import MapPin from "lucide-react-native/icons/map-pin";
import Phone from "lucide-react-native/icons/phone";
import { useEffect, useState } from "react";
import { AppState, Image, Linking, ScrollView, View } from "react-native";
import { appeler, avertir, confirmer } from "@/lib/actions";
import { api, BASE } from "@/lib/api";
import { TELEPHONE } from "@/lib/contact";
import { cleJour, decalerJour, duree, euros, heure, jourLong } from "@/lib/format";
import { ouvrirPaiement } from "@/lib/paiement";
import { ouvrirPdf } from "@/lib/pdf";
import { useRequete } from "@/lib/requete";
import { cc } from "@/lib/theme";
import { CATEGORIES, type DetailLavage, type PhotoLavage } from "@/lib/types";
import { Barre, Bouton, Carte, Encart, Etat, Info, Page, T, Titre } from "@/ui/base";
import { Etoiles, Succes } from "@/ui/client";
import { PastilleLavage } from "@/ui/Lavages";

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
  useEffect(() => {
    if (!attend) return;
    const t = setInterval(() => void recharger(), 4000);
    return () => clearInterval(t);
  }, [attend, recharger]);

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

  if (nouveau && d && !d.acompteAPayer && d.statut !== "ANNULE") return <Reserve d={d} />;

  const pied = d?.acompteAPayer ? (
    <>
      <Bouton enCours={enCours === "payer"} onPress={() => void payer()}>{`Payer l'acompte · ${euros(d.acompte)}`}</Bouton>
      <Bouton genre="contour" enCours={enCours === "annuler"} onPress={() => void annuler()}>Annuler la réservation</Bouton>
    </>
  ) : d?.suivi ? (
    <Bouton icone={MapPin} onPress={() => router.push(`/client/suivi/${d.id}`)}>{d.statut === "EN_ROUTE" ? "Suivre mon opérateur" : "Suivre ma prestation"}</Bouton>
  ) : d && (d.statut === "TERMINE" || d.statut === "ANNULE") ? (
    <Bouton onPress={() => router.push(`/client/reserver?pack=${d.packId}`)}>Réserver à nouveau</Bouton>
  ) : undefined;

  return (
    <Page entete={<Barre titre="Votre lavage" retour={nouveau ? () => router.dismissTo("/client") : undefined} />} pied={pied} rafraichir={() => void recharger()} enCours={chargement}>
      <Etat erreur={erreur} vide={!d} reessayer={() => void recharger()} />
      {d && (
        <>
          <Carte style={{ gap: 6 }}>
            <PastilleLavage lavage={d} />
            <T poids="tresGras" taille={24}>{jourLong(d.dateHeure)}</T>
            <T poids="demi" taille={17}>{`${heure(d.dateHeure)} · environ ${duree(d.dureeMinutes)}`}</T>
            {d.operateur && <T couleur={cc.gris}>{`Avec ${d.operateur}`}</T>}
          </Carte>
          {d.acompteAPayer && <Encart ton="orange">Votre créneau est gardé 30 minutes. La réservation est confirmée dès que l&apos;acompte est payé.</Encart>}
          <Carte style={{ gap: 10 }}>
            <Info nom="Formule" valeur={d.prestation} />
            {d.options.length > 0 && <Info nom="Options" valeur={d.options.join("\n")} />}
            <Info nom="Véhicule" valeur={[d.vehicule ?? CATEGORIES.find((k) => k.valeur === d.categorie)?.libelle, d.immatriculation].filter(Boolean).join(" · ")} />
            <Info nom="Adresse" valeur={`${d.adresse.adresse}\n${[d.adresse.codePostal, d.adresse.ville].filter(Boolean).join(" ")}`} />
          </Carte>
          <Carte style={{ gap: 10 }}>
            {d.fraisDeplacement > 0 && <Info nom="Dont déplacement" valeur={euros(d.fraisDeplacement)} />}
            <Info nom="Total" valeur={euros(d.prixTotal)} />
            {d.acompteRegle > 0 && <Info nom="Acompte payé" valeur={euros(d.acompteRegle)} />}
            {d.statut !== "ANNULE" && <Info nom="Reste à payer" valeur={euros(d.resteAPayer)} />}
          </Carte>
          {d.facture && (
            <Bouton genre="pale" icone={FileText} enCours={enCours === "facture"} onPress={() => void executer("facture", "Facture indisponible", () => ouvrirPdf(d.facture!, `Facture ${d.numeroFacture}`))}>{`Facture ${d.numeroFacture}`}</Bouton>
          )}
          {d.statut === "TERMINE" && <Avis key={d.id} id={d.id} note={d.note} lien={d.avisGoogle} />}
          <Galerie titre="Avant" photos={d.photosAvant} />
          <Galerie titre="Après" photos={d.photosApres} />
          {!d.acompteAPayer && d.statut !== "TERMINE" && d.statut !== "ANNULE" && (
            <Carte style={{ gap: 12 }}>
              <T couleur={cc.gris}>{d.statut === "EN_ATTENTE" || d.statut === "CONFIRME" ? "Pour déplacer ou annuler ce rendez-vous, appelez-nous." : "Une question sur votre lavage ?"}</T>
              <Bouton genre="contour" icone={Phone} onPress={() => void appeler(TELEPHONE)}>Appeler X Detailing</Bouton>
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
      {donnee && <Bouton genre="contour" onPress={() => void Linking.openURL(lien)}>Laisser un avis Google</Bouton>}
    </Carte>
  );
}

/** Le rappel part à 16 h UTC la veille (vercel.json) : trop tard, on ne l'annonce pas. */
function rappelPrevu(dateHeure: string) {
  return new Date() < new Date(`${decalerJour(cleJour(dateHeure), -1)}T16:00:00Z`);
}

function Reserve({ d }: { d: DetailLavage }) {
  return (
    <Page
      pied={
        <>
          <Bouton onPress={() => router.dismissTo("/client")}>Retour à l&apos;accueil</Bouton>
          <Bouton genre="contour" onPress={() => router.setParams({ nouveau: undefined })}>Voir ma réservation</Bouton>
        </>
      }
    >
      <Succes titre="C'est réservé !" />
      <T couleur={cc.gris} taille={15.5} style={{ textAlign: "center", paddingHorizontal: 20, lineHeight: 23 }}>{`${d.prestation} · ${jourLong(d.dateHeure)} à ${heure(d.dateHeure)}\n${d.adresse.adresse}, ${d.adresse.ville}`}</T>
      <Carte style={{ gap: 9, marginTop: 4 }}>
        {d.acompteRegle > 0 && <T>{`✓ Acompte de ${euros(d.acompteRegle)} payé`}</T>}
        <T>{`✓ Confirmation envoyée par ${d.confirmeParSms ? "SMS et e-mail" : "e-mail"}`}</T>
        {rappelPrevu(d.dateHeure) && <T>✓ Rappel par SMS la veille</T>}
        <T poids="gras" couleur={cc.violet}>Le jour J, vous suivez le camion en direct.</T>
      </Carte>
    </Page>
  );
}

function Galerie({ titre, photos }: { titre: string; photos: PhotoLavage[] }) {
  if (photos.length === 0) return null;
  return (
    <>
      <Titre>{titre}</Titre>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
        {photos.map((p) => (
          <View key={p.chemin} style={{ gap: 5 }}>
            <Image source={{ uri: `${BASE}${p.chemin}` }} style={{ width: 220, height: 165, borderRadius: 16, backgroundColor: cc.trait }} accessibilityLabel={`${p.libelle}, ${titre.toLowerCase()}`} />
            <T taille={13} couleur={cc.gris}>{p.libelle}</T>
          </View>
        ))}
      </ScrollView>
    </>
  );
}
