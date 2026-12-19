import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import Check from "lucide-react-native/icons/check";
import CircleQuestionMark from "lucide-react-native/icons/circle-question-mark";
import MessageSquare from "lucide-react-native/icons/message-square";
import Nfc from "lucide-react-native/icons/nfc";
import Phone from "lucide-react-native/icons/phone";
import Star from "lucide-react-native/icons/star";
import X from "lucide-react-native/icons/x";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Animated, AppState, Easing, Linking, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { appeler, avertir, confirmer, ecrireSms } from "@/lib/actions";
import { api } from "@/lib/api";
import { TELEPHONE } from "@/lib/contact";
import { duree, euros, heure, jourLong } from "@/lib/format";
import { ouvrirPaiement } from "@/lib/paiement";
import { useRequete } from "@/lib/requete";
import { cc } from "@/lib/theme";
import type { Statut, SuiviLavage } from "@/lib/types";
import { Barre, Bouton, Encart, Etat, Page, retour, T, Vide, type Icone } from "@/ui/base";
import { CarteTrajet } from "@/ui/CarteTrajet";
import { Bandeau, Barres, CarteSignature, Comparateur, Etoiles, Succes, TitrePage, vueComparable, VuesPrises } from "@/ui/client";
import { Anneau } from "@/ui/dessins";

const RELEVE_MS = 8000;
const ANCIENNE_MS = 2 * 60000;
const RETARD_MS = 10 * 60000;
const SUR_PLACE: Statut[] = ["ARRIVE", "CONTROLE", "PHOTOS_AVANT"];
const LAVAGE: Statut[] = ["LAVAGE", "EN_COURS"];

/** Ce que le bandeau annonce quand le lavage passe à cette étape. */
function annonce(statut: Statut, qui: string) {
  if (statut === "EN_ROUTE") return `${qui} a démarré son trajet. Suivez son arrivée en direct.`;
  if (SUR_PLACE.includes(statut)) return `${qui} est sur place.`;
  if (LAVAGE.includes(statut)) return `${qui} commence la prestation.`;
  if (statut === "PHOTOS_APRES") return "Votre voiture est prête ! Venez découvrir le résultat.";
  return null;
}

export default function Suivi() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { donnees: d, erreur, recharger } = useRequete<SuiviLavage>(`/api/client/reservations/${encodeURIComponent(id)}/suivi`);
  const [maintenant, setMaintenant] = useState(() => Date.now());
  const [solde, setSolde] = useState(false);
  const fini = d?.statut === "TERMINE" || d?.statut === "ANNULE";

  // Relevé régulier, tant que l'écran est devant et que le lavage n'est pas fini.
  useFocusEffect(
    useCallback(() => {
      if (fini) return;
      const relever = () => {
        setMaintenant(Date.now());
        void recharger();
      };
      const t = setInterval(relever, RELEVE_MS);
      const ecoute = AppState.addEventListener("change", (etat) => etat === "active" && relever());
      return () => {
        clearInterval(t);
        ecoute.remove();
      };
    }, [fini, recharger])
  );

  // Bandeau : comparé pendant le rendu à ce qui était affiché juste avant.
  const qui = d?.operateur ?? "Votre opérateur";
  const minutes = d?.statut === "EN_ROUTE" ? (d.trajet?.minutes ?? null) : null;
  const proche = minutes !== null && minutes <= 2;
  const [vu, setVu] = useState<{ statut: Statut; proche: boolean } | null>(null);
  const [message, setMessage] = useState<{ cle: string; texte: string } | null>(null);
  if (d && (vu?.statut !== d.statut || vu.proche !== proche)) {
    const debut = !vu && d.statut === "EN_ROUTE" && !!d.departA && maintenant - new Date(d.departA).getTime() < ANCIENNE_MS;
    // Contrôle puis photos : c'est une seule et même étape pour le client.
    const memeEtape = !!vu && annonce(vu.statut, qui) === annonce(d.statut, qui);
    const texte = proche && !vu?.proche ? `${qui} arrive dans ${Math.max(1, minutes!)} min. Préparez vos clés !` : debut || (vu && !memeEtape) ? annonce(d.statut, qui) : null;
    setVu({ statut: d.statut, proche });
    if (texte) setMessage({ cle: `${d.statut}${proche}`, texte });
  }

  const fermer = <Barre titre="" retour={retour} />;
  let ecran: ReactNode;
  if (!d) ecran = <Page entete={fermer}><Etat erreur={erreur} vide reessayer={() => void recharger()} /></Page>;
  else if (d.statut === "EN_ROUTE") ecran = <Trajet d={d} qui={qui} maintenant={maintenant} />;
  else if (SUR_PLACE.includes(d.statut)) ecran = <SurPlace d={d} qui={qui} />;
  else if (LAVAGE.includes(d.statut)) ecran = <EnCours d={d} qui={qui} maintenant={maintenant} />;
  else if (d.statut === "PAIEMENT" && solde) ecran = <Solde d={d} qui={qui} recharger={recharger} />;
  else if (d.statut === "PHOTOS_APRES" || d.statut === "PAIEMENT") ecran = <Pret d={d} qui={qui} suite={() => setSolde(true)} />;
  else if (d.statut === "TERMINE") ecran = <Fini d={d} />;
  else
    ecran = (
      <Page entete={fermer}>
        <Vide>{d.statut === "ANNULE" ? "Ce lavage est annulé." : `Rendez-vous ${jourLong(d.dateHeure).toLowerCase()} à ${heure(d.dateHeure)}. Le direct s'ouvrira quand votre opérateur prendra la route.`}</Vide>
      </Page>
    );
  return (
    <View style={{ flex: 1, backgroundColor: cc.fond }}>
      {ecran}
      <Bandeau message={message} />
    </View>
  );
}

const aide = async () => {
  if (await confirmer("Besoin d'aide ?", "Nous répondons au téléphone, même pendant votre prestation.", "Appeler")) await appeler(TELEPHONE);
};

/** En-tête des étapes qui suivent le trajet : les barres, et de quoi sortir ou appeler. */
function Haut({ rang, titre }: { rang: number; titre: string }) {
  return (
    <View style={{ gap: 14, marginBottom: 4 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <Rond icone={X} label="Fermer" onPress={retour} />
        <Aide />
      </View>
      <Barres rang={rang} total={5} titre={titre} />
    </View>
  );
}
const Rond = ({ icone: Ic, label, onPress, gris = false }: { icone: Icone; label: string; onPress: () => void; gris?: boolean }) => (
  <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => [{ width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", backgroundColor: gris ? "#ECEBF1" : "#fff", opacity: pressed ? 0.7 : 1 }, !gris && s.ombre]}>
    <Ic color={cc.encre} size={20} />
  </Pressable>
);
const Aide = () => (
  <Pressable onPress={() => void aide()} accessibilityRole="button" style={({ pressed }) => [{ height: 48, borderRadius: 24, paddingHorizontal: 16, flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: "#fff", opacity: pressed ? 0.7 : 1 }, s.ombre]}>
    <CircleQuestionMark color={cc.encre} size={18} />
    <T poids="gras" taille={15.5}>Aide</T>
  </Pressable>
);

function Trajet({ d, qui, maintenant }: { d: SuiviLavage; qui: string; maintenant: number }) {
  const marges = useSafeAreaInsets();
  const t = d.trajet;
  const { latitude, longitude, adresse } = d.destination;
  const releve = t?.positionAt ? new Date(t.positionAt).getTime() : null;
  const arrivee = t?.minutes != null ? (releve ?? maintenant) + t.minutes * 60000 : null;
  const aLHeure = arrivee !== null && arrivee <= new Date(d.dateHeure).getTime() + RETARD_MS;
  const vers = arrivee !== null ? `Arrivée vers ${heure(new Date(arrivee).toISOString())}` : null;
  const titre = t?.minutes != null ? `Arrivée dans ${Math.max(1, t.minutes)} min` : `${qui} démarre son trajet…`;
  return (
    <View style={{ flex: 1 }}>
      <View style={{ flex: 1, marginBottom: -24 }}>
        <CarteTrajet operateur={t} destination={latitude != null && longitude != null ? { latitude, longitude } : null} trace={t?.trace ?? []} />
      </View>
      <View pointerEvents="box-none" style={{ position: "absolute", top: marges.top + 10, left: 16, right: 16, flexDirection: "row", justifyContent: "space-between" }}>
        <Rond icone={X} label="Fermer" onPress={retour} />
        <Aide />
      </View>
      <View style={{ backgroundColor: cc.fond, borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingHorizontal: 20, paddingTop: 11, paddingBottom: Math.max(marges.bottom, 16) + 20 }}>
        <View style={{ alignSelf: "center", width: 44, height: 4.5, borderRadius: 3, backgroundColor: "#D6D3DE", marginBottom: 16 }} />
        <View accessibilityLiveRegion="polite" style={{ alignItems: "center", gap: 3 }}>
          <T poids="tresGras" taille={22.5} style={{ textAlign: "center", letterSpacing: -0.3 }}>{titre}</T>
          <T couleur={cc.gris}>{vers ? (aLHeure ? `À l'heure · ${vers}` : `${vers} · prévue à ${heure(d.dateHeure)}`) : `Rendez-vous à ${heure(d.dateHeure)}`}</T>
        </View>
        <View style={{ marginVertical: 18 }}><Barres rang={2} total={5} titre="En route" /></View>
        {releve !== null && maintenant - releve > ANCIENNE_MS && <View style={{ marginBottom: 14 }}><Encart ton="jaune">{`Dernière position reçue à ${heure(t!.positionAt!)}. Elle se mettra à jour dès que le réseau reviendra.`}</Encart></View>}
        <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
          <View style={{ width: 54, height: 54, borderRadius: 27, backgroundColor: cc.nuit, borderWidth: 2, borderColor: "#E7E0F8", alignItems: "center", justifyContent: "center" }}><T poids="gras" taille={21} couleur={cc.lavande}>{(d.operateur ?? "X").charAt(0).toUpperCase()}</T></View>
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
              <T poids="gras" taille={17}>{qui}</T>
              {d.noteOperateur !== null && <><Star color="#4E4A58" fill="#4E4A58" size={12} /><T poids="demi" taille={13.5} couleur="#4E4A58" accessibilityLabel={`noté ${d.noteOperateur} sur 5`}>{d.noteOperateur.toLocaleString("fr-FR")}</T></>}
            </View>
            <T taille={14} couleur={cc.gris}>{`Camion X Detailing · ${d.prestation}`}</T>
          </View>
          <Rond gris icone={MessageSquare} label="Écrire à X Detailing" onPress={() => void ecrireSms(TELEPHONE)} />
          <Rond gris icone={Phone} label="Appeler X Detailing" onPress={() => void appeler(TELEPHONE)} />
        </View>
        <T taille={12.5} couleur={cc.gris} style={{ marginTop: 14 }} numberOfLines={1}>{adresse}</T>
      </View>
    </View>
  );
}

function SurPlace({ d, qui }: { d: SuiviLavage; qui: string }) {
  const n = d.photosAvant.length;
  return (
    <Page entete={<Haut rang={3} titre="Sur place" />}>
      <TitrePage detail={n >= 6 || (n > 0 && d.controleSigneA) ? `${n} photo${n > 1 ? "s prises. Elles sont" : " prise. Elle est"} aussi dans votre espace.` : `${qui} fait le tour du véhicule et prend quelques photos (facultatives)…`}>{`${qui} est sur place`}</TitrePage>
      <VuesPrises photos={d.photosAvant} />
      <Degats d={d} qui={qui} />
      {d.controleSigneA
        ? <CarteSignature signe titre="État du véhicule signé" detail={`Signé avec ${qui} à ${heure(d.controleSigneA)}`} />
        : <CarteSignature signe={false} titre={`${qui} vous tendra son téléphone`} detail="Vous signerez l'état du véhicule sur son écran." />}
    </Page>
  );
}
function Degats({ d, qui }: { d: SuiviLavage; qui: string }) {
  if (d.degats.length === 0) return null;
  return (
    <View style={{ backgroundColor: "#FEF6E7", borderWidth: 1, borderColor: "#F3D9A2", borderRadius: 18, padding: 16 }}>
      <T style={{ lineHeight: 21 }}>{`${qui} a signalé : `}<T poids="gras">{d.degats.join(", ").toLowerCase()}</T>. C&apos;est noté au dossier pour vous protéger tous les deux.</T>
    </View>
  );
}

function EnCours({ d, qui, maintenant }: { d: SuiviLavage; qui: string; maintenant: number }) {
  const ecoule = d.lavageA ? Math.max(0, Math.floor((maintenant - new Date(d.lavageA).getTime()) / 60000)) : 0;
  // Une estimation au temps écoulé : elle ne dit jamais « fini » avant l'opérateur.
  const part = Math.min(0.99, ecoule / Math.max(1, d.dureeMinutes));
  const actuelle = d.etapes.find((e) => !e.faite);
  return (
    <Page entete={<Haut rang={4} titre="Prestation en cours" />}>
      <View style={{ backgroundColor: cc.nuit, borderRadius: 22, padding: 22, flexDirection: "row", alignItems: "center", gap: 20 }}>
        <View accessible accessibilityLabel={`Environ ${Math.round(part * 100)} % du temps prévu`} style={{ width: 90, height: 90, alignItems: "center", justifyContent: "center" }}>
          <View style={StyleSheet.absoluteFill}><Anneau part={part} taille={90} trait={9} fond="#231D30" couleur="#7C4DF0" /></View>
          <T poids="gras" taille={21} couleur="#fff">{`${Math.round(part * 100)}%`}</T>
        </View>
        <View style={{ flex: 1, gap: 3 }}>
          <T poids="gras" taille={12.5} couleur={cc.lavande} style={{ letterSpacing: 0.9 }}>PRESTATION EN COURS</T>
          <T poids="gras" taille={20} couleur="#fff">{d.prestation}</T>
          <T taille={14} couleur="#B9B4C6">{`${duree(ecoule)} sur environ ${duree(d.dureeMinutes)}`}</T>
        </View>
      </View>
      {d.etapes.length > 0 && (
        <>
          <T poids="gras" taille={18} style={{ marginTop: 10 }} accessibilityRole="header">{`Ce que fait ${qui}`}</T>
          <View style={{ borderWidth: 1, borderColor: cc.trait, borderRadius: 20, overflow: "hidden" }}>
            {d.etapes.map((e, i) => (
              <View key={e.libelle} accessible accessibilityLabel={`${e.libelle} : ${e.faite ? "fait" : "à venir"}`} style={{ flexDirection: "row", alignItems: "center", gap: 14, minHeight: 53, paddingHorizontal: 16, paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderColor: cc.trait }}>
                <View style={{ width: 26, height: 26, borderRadius: 8, borderWidth: 1.8, borderColor: e.faite ? cc.violet : "#B9C0CE", backgroundColor: e.faite ? cc.violet : cc.fond, alignItems: "center", justifyContent: "center" }}>{e.faite && <Check color="#fff" size={15} strokeWidth={3} />}</View>
                <T taille={16} poids={e === actuelle ? "gras" : "normal"} couleur={e.faite ? cc.gris : cc.encre} style={[{ flex: 1 }, e.faite && { textDecorationLine: "line-through" }]}>{e.libelle}</T>
              </View>
            ))}
          </View>
        </>
      )}
      <Degats d={d} qui={qui} />
      {d.messages.map((m) => (
        <View key={m.id} accessibilityLiveRegion="polite" style={{ alignSelf: "flex-start", maxWidth: "87%", backgroundColor: cc.carte, borderWidth: 1, borderColor: cc.trait, borderRadius: 18, borderBottomLeftRadius: 4, paddingHorizontal: 15, paddingVertical: 12 }}>
          <T poids="gras" taille={13.5}>{qui}</T>
          <T taille={14} style={{ lineHeight: 20.5 }}>{m.texte}</T>
        </View>
      ))}
    </Page>
  );
}

function Pret({ d, qui, suite }: { d: SuiviLavage; qui: string; suite: () => void }) {
  const vue = vueComparable(d.photosAvant, d.photosApres);
  return (
    <Page entete={<Haut rang={5} titre="Votre voiture est prête" />}>
      <TitrePage detail={vue ? "Glissez pour comparer avant et après." : "Venez découvrir le résultat."}>Votre voiture est prête !</TitrePage>
      {vue && <Comparateur avant={vue.avant} apres={vue.apres} />}
      {d.finSigneeA
        ? <CarteSignature signe titre="Fin de prestation signée" detail={d.photosApres.length > 0 ? "Photos après ajoutées à votre espace" : `Signée à ${heure(d.finSigneeA)}`} />
        : <CarteSignature signe={false} titre={`${qui} vous fait signer la fin`} detail="Sur son téléphone, après le tour du véhicule." />}
      <Bouton inactif={d.statut !== "PAIEMENT"} onPress={suite}>Passer au paiement du solde</Bouton>
    </Page>
  );
}

function Solde({ d, qui, recharger }: { d: SuiviLavage; qui: string; recharger: () => Promise<void> }) {
  const [enCours, setEnCours] = useState(false);
  const payer = async () => {
    setEnCours(true);
    try {
      const { url } = await api<{ url: string }>(`/api/client/reservations/${encodeURIComponent(d.id)}/solde`, { methode: "POST" });
      await ouvrirPaiement(url);
      await recharger();
    } catch (e) {
      avertir("Paiement impossible", e instanceof Error ? e.message : undefined);
    } finally {
      setEnCours(false);
    }
  };
  return (
    <Page entete={<Haut rang={5} titre="Paiement du solde" />}>
      <View style={{ alignItems: "center", gap: 6, marginVertical: 8 }}>
        <T couleur={cc.gris} taille={15.5}>Reste à payer</T>
        <T poids="tresGras" taille={46} style={{ letterSpacing: -1 }}>{euros(d.resteAPayer)}</T>
        <T couleur={cc.gris} taille={14}>{[d.acompteRegle > 0 && `Acompte de ${euros(d.acompteRegle)} déjà payé`, `total ${euros(d.prixTotal)}`].filter(Boolean).join(" · ")}</T>
      </View>
      <View style={{ backgroundColor: cc.nuit, borderRadius: 24, padding: 18, paddingTop: 26, alignItems: "center", gap: 12 }}>
        <Ondes />
        <T poids="gras" taille={18} couleur="#fff" style={{ textAlign: "center" }}>{`${qui} encaisse sur place`}</T>
        <T taille={14.5} couleur="#A29DAE" style={{ textAlign: "center", lineHeight: 21 }}>{`Par carte ou en espèces.${d.paiementEnLigne ? " Vous pouvez aussi régler ici, depuis votre téléphone. Paiement sécurisé par Stripe." : ""}`}</T>
        {d.paiementEnLigne && <Bouton genre="blanc" enCours={enCours} onPress={() => void payer()} style={{ alignSelf: "stretch", marginTop: 4 }}>Payer par carte ici</Bouton>}
      </View>
      {d.paiementEnLigne && <T taille={13.5} couleur={cc.gris} style={{ textAlign: "center" }}>{`${qui} peut aussi vous envoyer un lien de paiement par SMS.`}</T>}
    </Page>
  );
}
function Ondes() {
  const [onde] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const boucle = Animated.loop(Animated.timing(onde, { toValue: 1, duration: 2200, easing: Easing.out(Easing.ease), useNativeDriver: true }));
    boucle.start();
    return () => boucle.stop();
  }, [onde]);
  return (
    <View style={{ width: 144, height: 130, alignItems: "center", justifyContent: "center" }}>
      {[1.5, 2].map((taille) => (
        <Animated.View key={taille} style={{ position: "absolute", width: 70, height: 70, borderRadius: 35, borderWidth: 1, borderColor: cc.violetVif, opacity: onde.interpolate({ inputRange: [0, 1], outputRange: [0.9, 0] }), transform: [{ scale: onde.interpolate({ inputRange: [0, 1], outputRange: [1, taille] }) }] }} />
      ))}
      <View style={{ width: 70, height: 70, borderRadius: 35, backgroundColor: cc.violetVif, alignItems: "center", justifyContent: "center" }}><Nfc color="#fff" size={28} /></View>
    </View>
  );
}

function Fini({ d }: { d: SuiviLavage }) {
  const [note, setNote] = useState(d.note !== null);
  const photos = d.photosAvant.length + d.photosApres.length > 0;
  const lignes = [d.numeroFacture && `Facture de ${euros(d.prixTotal)} envoyée par e-mail`, photos && "Photos avant/après dans votre espace"].filter((l) => typeof l === "string" && l !== "") as string[];
  return (
    <Page
      pied={
        <>
          <Bouton onPress={() => router.dismissTo("/client")}>Retour à l&apos;accueil</Bouton>
          <Bouton genre="contour" onPress={() => router.replace(`/client/lavage/${d.id}`)}>{photos ? (d.numeroFacture ? "Voir mes photos et ma facture" : "Voir mes photos") : "Voir le détail"}</Bouton>
        </>
      }
    >
      <Succes titre={d.payeA ? "Paiement reçu, merci !" : "Prestation terminée, merci !"} />
      {d.payeA && (
        <View style={{ alignItems: "center", gap: 10 }}>
          <T poids="tresGras" taille={30}>{euros(d.prixTotal - d.acompteRegle)}</T>
          {d.modePaiement && <T couleur={cc.gris} taille={14}>{d.modePaiement === "CARTE" ? "Carte bancaire" : "Espèces"}</T>}
        </View>
      )}
      <View>
        {lignes.map((l) => (
          <View key={l} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 14, borderBottomWidth: 1, borderColor: cc.trait }}>
            <Check color={cc.vertVif} size={18} />
            <T taille={15.5} style={{ flex: 1 }}>{l}</T>
          </View>
        ))}
      </View>
      <T poids="gras" taille={16} style={{ textAlign: "center", marginTop: 10 }}>{note ? "Merci pour votre note" : "Comment s'est passée la prestation ?"}</T>
      <Etoiles id={d.id} depart={d.note} surNote={() => setNote(true)} />
      {note && <Bouton genre="pale" onPress={() => void Linking.openURL(d.avisGoogle)}>Laisser un avis Google</Bouton>}
    </Page>
  );
}

const s = StyleSheet.create({ ombre: { shadowColor: "#0C0810", shadowOpacity: 0.14, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 4 } });
