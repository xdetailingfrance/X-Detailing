import { Image } from "expo-image";
import { router, useScrollToTop } from "expo-router";
import ArrowRight from "lucide-react-native/icons/arrow-right";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import Clock from "lucide-react-native/icons/clock";
import MapPin from "lucide-react-native/icons/map-pin";
import Phone from "lucide-react-native/icons/phone";
import { useRef, useState, type ComponentRef } from "react";
import { RefreshControl, ScrollView, TextInput, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { appeler } from "@/lib/actions";
import { TELEPHONE } from "@/lib/contact";
import { heure, ilYa, jourLong } from "@/lib/format";
import { desPrix, prix, promotionEnCours } from "@/lib/offre";
import { useRequete } from "@/lib/requete";
import { useSession } from "@/lib/session";
import { c, graisse, rayon } from "@/lib/theme";
import type { AccueilClient, Catalogue, Lavage, Lieu, Point, Prestation } from "@/lib/types";
import { BoutonIcone, Etat, Ligne, Liste, Logo, Squelette, T, Touche } from "@/ui/base";
import { CarteCamions } from "@/ui/CarteCamions";
import { ecrireLieu } from "@/ui/ChampAdresse";
import { enDirect, ouvrirLavage, refaireLavage } from "@/ui/Lavages";
import { Cloche } from "@/ui/Notifications";
import { photoFormule, PHOTOS, REALISATIONS } from "@/ui/photos-maison";

const reserver = (pack?: string) => router.push(pack ? `/client/reserver?pack=${encodeURIComponent(pack)}` : "/client/reserver");
const reserverIci = (adresse: string) => router.push(`/client/reserver?adresse=${encodeURIComponent(adresse)}`);

export default function Accueil() {
  const { compte } = useSession();
  const marges = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { donnees: catalogue, erreur, recharger } = useRequete<Catalogue>("/api/reservation/catalogue", true);
  const { donnees: d, recharger: relire } = useRequete<AccueilClient>(compte ? "/api/client/accueil" : null, true);
  const { donnees: flotte, recharger: relireCamions } = useRequete<Camions>("/api/reservation/camions");
  const [adresse, setAdresse] = useState("");
  const [tire, setTire] = useState(false);
  const [decolle, setDecolle] = useState(false);
  const page = useRef<ComponentRef<typeof ScrollView>>(null);
  useScrollToTop(page);

  const prochain = d?.aVenir.find(enDirect) ?? d?.aVenir[0];
  const dernier = prochain ? undefined : d?.historique.find((l) => l.statut === "TERMINE");
  const connues = (d?.adresses ?? []).filter((a): a is Lieu => !!a.codePostal).slice(0, 2);
  const formules = catalogue ? [...catalogue.prestations].sort((a, b) => Number(b.plusChoisie) - Number(a.plusChoisie)) : [];
  const [vedette, ...autres] = formules;
  const chercher = () => {
    const q = adresse.trim();
    if (q) reserverIci(q);
    else reserver();
  };
  const actualiser = async () => {
    setTire(true);
    await Promise.all([recharger(), relire(), relireCamions()]);
    setTire(false);
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.fond }}>
      <View style={{ paddingTop: marges.top + 6, paddingBottom: 10, paddingHorizontal: 20, flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: c.fond, borderBottomWidth: 1, borderColor: decolle ? c.trait : c.fond }}>
        <Logo taille={40} />
        <T poids="demi" taille={17} style={{ flex: 1 }} numberOfLines={1}>{compte?.client ? `Bonjour ${compte.client.prenom}` : "X Detailing"}</T>
        <Cloche />
        <BoutonIcone icone={Phone} label="Appeler X Detailing" onPress={() => void appeler(TELEPHONE)} />
      </View>
      <ScrollView
        ref={page}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        scrollEventThrottle={32}
        onScroll={(e) => setDecolle(e.nativeEvent.contentOffset.y > 6)}
        contentContainerStyle={{ paddingTop: 16, paddingBottom: 48, paddingHorizontal: 20, gap: 40 }}
        refreshControl={<RefreshControl refreshing={tire} onRefresh={() => void actualiser()} tintColor={c.encre} />}
      >
        <View style={{ gap: 20 }}>
          {prochain && enDirect(prochain) && <Prochain lavage={prochain} />}
          <T poids="gras" taille={width < 350 ? 29 : 36} accessibilityRole="header">{"Votre voiture lavée,\nlà où elle est garée."}</T>
          <View>
            <View style={{ flexDirection: "row", alignItems: "center", backgroundColor: c.surface, borderRadius: rayon.pilule, padding: 6, paddingLeft: 20, gap: 12 }}>
              <MapPin color={c.encre} size={22} />
              <TextInput value={adresse} onChangeText={setAdresse} onSubmitEditing={chercher} returnKeyType="go" autoCorrect={false} placeholder="Où est la voiture ?" placeholderTextColor={c.gris} selectionColor={c.encre} accessibilityLabel="Où est garée votre voiture ?" maxFontSizeMultiplier={1.3} style={{ flex: 1, minWidth: 0, fontWeight: graisse.moyen, fontSize: 19, color: c.encre, paddingVertical: 14, outlineWidth: 0 }} />
              <Touche vibre onPress={chercher} accessibilityLabel="Réserver à cette adresse" fondPresse={c.traitNuit} style={{ width: 52, height: 52, borderRadius: 26, alignItems: "center", justifyContent: "center", backgroundColor: c.encre }}>
                <ArrowRight color="#fff" size={24} />
              </Touche>
            </View>
            {connues.length > 0 && (
              <View style={{ marginTop: 8 }}>
                <Liste>{connues.map((a) => <Ligne key={ecrireLieu(a)} icone={Clock} titre={a.adresse} detail={`${a.codePostal} ${a.ville}`} onPress={() => reserverIci(ecrireLieu(a))} />)}</Liste>
              </View>
            )}
          </View>
          {flotte && flotte.disponibles > 0 && <Disponibles {...flotte} />}
          {prochain && !enDirect(prochain) && <Prochain lavage={prochain} />}
          {dernier && catalogue?.prestations.some((p) => p.packId === dernier.packId) && <Refaire lavage={dernier} />}
          {catalogue && <Promotion catalogue={catalogue} />}
          {erreur && <Etat erreur={erreur} vide={false} reessayer={() => void recharger()} />}
        </View>

        {!catalogue && !erreur && (
          <View accessible accessibilityLabel="Chargement des formules" style={{ gap: 14 }}>
            <Squelette style={{ width: 170, height: 26 }} />
            <Squelette style={{ width: "100%", aspectRatio: 1.45, borderRadius: rayon.photo }} />
            <Squelette style={{ width: "60%", height: 18 }} />
            <Squelette style={{ width: "40%", height: 14 }} />
          </View>
        )}
        {catalogue && vedette && (
          <>
            <View style={{ gap: 8 }}>
              <Section>Nos formules</Section>
              <Vedette formule={vedette} />
              <View style={{ marginTop: 8 }}><Liste>{autres.map((p) => <LigneFormule key={p.packId} formule={p} />)}</Liste></View>
            </View>
            <View style={{ gap: 16 }}>
              <Section>Nos réalisations</Section>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} decelerationRate="fast" snapToInterval={232} style={{ marginHorizontal: -20 }} contentContainerStyle={{ paddingHorizontal: 20, gap: 12 }}>
                {REALISATIONS.map((r) => (
                  <View key={r.nom} style={{ width: 220, gap: 10 }}>
                    <Image source={r.photo} style={{ width: 220, height: 270, borderRadius: rayon.photo, backgroundColor: c.surface }} contentFit="cover" transition={200} accessibilityLabel={`${r.nom}, ${r.detail.toLowerCase()}, après notre passage`} />
                    <View>
                      <T poids="demi">{r.nom}</T>
                      <T taille={14} couleur={c.gris}>{r.detail}</T>
                    </View>
                  </View>
                ))}
              </ScrollView>
            </View>
            <View style={{ gap: 20 }}>
              <Section>Comment ça marche</Section>
              <Etape n={1} titre="Réservez en une minute">{`Formule, adresse et créneau. Un acompte de ${Math.round(catalogue.tauxAcompte * 100)} % bloque la date.`}</Etape>
              <Etape n={2} titre="On vient à vous">{`Eau, produits et matériel fournis.${catalogue.zone.offertKm > 0 ? ` Déplacement offert jusqu'à ${catalogue.zone.offertKm} km.` : ""} Vous suivez le camion en direct.`}</Etape>
              <Etape n={3} titre="Vous retrouvez une voiture nette">Photos avant et après, solde réglé sur place, facture par e-mail.</Etape>
            </View>
          </>
        )}
      </ScrollView>
    </View>
  );
}

type Camions = { disponibles: number; camions: Point[] };
/** Les camions qui se sont déclarés prêts. Aucun : rien ne s'affiche. */
function Disponibles({ disponibles: n, camions }: Camions) {
  return (
    <View accessible accessibilityLabel={n > 1 ? `${n} camions disponibles` : "Un camion disponible"} style={{ borderRadius: rayon.photo, overflow: "hidden", backgroundColor: c.surface }}>
      <CarteCamions camions={camions} />
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, padding: 16 }}>
        <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: c.vert }} />
        <View style={{ flex: 1 }}>
          <T poids="demi" taille={17}>{n > 1 ? `${n} camions disponibles` : "Un camion disponible"}</T>
          <T taille={14} couleur={c.gris}>{camions.length ? "Position approchée, en ce moment" : "Prêt à intervenir en ce moment"}</T>
        </View>
      </View>
    </View>
  );
}

const Section = ({ children }: { children: string }) => <T poids="gras" taille={26} accessibilityRole="header">{children}</T>;

function Etape({ n, titre, children }: { n: number; titre: string; children: string }) {
  return (
    <View style={{ flexDirection: "row", gap: 16 }}>
      <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: c.encre, alignItems: "center", justifyContent: "center" }}><T poids="gras" taille={16} couleur="#fff" maxFontSizeMultiplier={1}>{String(n)}</T></View>
      <View style={{ flex: 1, gap: 2, paddingTop: 5 }}>
        <T poids="demi" taille={17}>{titre}</T>
        <T couleur={c.gris}>{children}</T>
      </View>
    </View>
  );
}

function Prix({ formule: p, taille = 16 }: { formule: Prestation; taille?: number }) {
  const { prix: net, prixPlein, plusieurs } = desPrix(p);
  return (
    <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8 }}>
      <T poids="demi" taille={taille}>{`${plusieurs ? "Dès " : ""}${prix(net)}`}</T>
      {prixPlein > net && <T taille={taille - 1} couleur={c.gris} style={{ textDecorationLine: "line-through" }}>{prix(prixPlein)}</T>}
    </View>
  );
}

/** La formule mise en avant au back-office, sinon la première. */
function Vedette({ formule: p }: { formule: Prestation }) {
  return (
    <Touche onPress={() => reserver(p.packId)} accessibilityLabel={`${p.titre}, ${prix(desPrix(p).prix)}`} style={{ gap: 12, marginTop: 8 }}>
      <View>
        <Image {...photoFormule(p.titre)} style={{ width: "100%", aspectRatio: 1.45, borderRadius: rayon.photo, backgroundColor: c.surface }} contentFit="cover" transition={200} />
        {p.plusChoisie && <View style={{ position: "absolute", top: 14, left: 14, backgroundColor: "#fff", borderRadius: rayon.pilule, paddingHorizontal: 12, paddingVertical: 6 }}><T poids="demi" taille={14}>La plus choisie</T></View>}
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View style={{ flex: 1, gap: 3 }}>
          <T poids="gras" taille={20}>{p.titre.trim()}</T>
          <Prix formule={p} taille={17} />
          <T taille={15} couleur={c.gris}>{[p.duree, p.surtitre].filter(Boolean).join(" · ")}</T>
        </View>
        <View style={{ backgroundColor: c.encre, borderRadius: rayon.pilule, paddingHorizontal: 20, minHeight: 44, justifyContent: "center" }}><T poids="demi" couleur="#fff">Réserver</T></View>
      </View>
    </Touche>
  );
}

function LigneFormule({ formule: p }: { formule: Prestation }) {
  return (
    <Touche onPress={() => reserver(p.packId)} style={{ flexDirection: "row", alignItems: "center", gap: 16, paddingHorizontal: 16, paddingVertical: 18 }}>
      <View style={{ flex: 1, gap: 3 }}>
        <T poids="demi" taille={18}>{p.titre.trim()}</T>
        <Prix formule={p} />
        <T taille={15} couleur={c.gris}>{[p.duree, p.surtitre].filter(Boolean).join(" · ")}</T>
      </View>
      <Image {...photoFormule(p.titre)} style={{ width: 108, height: 108, borderRadius: rayon.photo, backgroundColor: c.surface }} contentFit="cover" transition={200} />
    </Touche>
  );
}

function Promotion({ catalogue }: { catalogue: Catalogue }) {
  const p = promotionEnCours(catalogue);
  if (!p) return null;
  return (
    <Touche onPress={() => reserver()} style={{ flexDirection: "row", backgroundColor: c.accentPale, borderRadius: rayon.photo, overflow: "hidden", minHeight: 148 }}>
      <View style={{ flex: 1, padding: 20, justifyContent: "space-between", gap: 14 }}>
        <View style={{ gap: 3 }}>
          <T poids="gras" taille={24} couleur={c.accent}>{p.valeur}</T>
          <T poids="demi">{p.nom}</T>
          <T taille={14} couleur={c.gris}>{`Sur ${p.partout ? "toutes les formules" : "certaines formules"}`}</T>
        </View>
        <View style={{ alignSelf: "flex-start", backgroundColor: c.encre, borderRadius: rayon.pilule, paddingHorizontal: 16, paddingVertical: 8 }}><T poids="demi" taille={14} couleur="#fff">En profiter</T></View>
      </View>
      <Image source={PHOTOS.volkswagen} style={{ width: "40%" }} contentFit="cover" />
    </Touche>
  );
}

/** « Commander à nouveau » : la même formule, pour la même voiture. */
function Refaire({ lavage: l }: { lavage: Lavage }) {
  return (
    <Touche onPress={() => refaireLavage(l)} accessibilityLabel={`Refaire laver ma voiture, ${l.prestation}`} style={{ flexDirection: "row", alignItems: "center", gap: 14, backgroundColor: c.surface, borderRadius: rayon.photo, padding: 14 }}>
      <Image {...photoFormule(l.prestation)} style={{ width: 64, height: 64, borderRadius: rayon.surface }} contentFit="cover" />
      <View style={{ flex: 1, gap: 2 }}>
        <T poids="demi" taille={17}>Refaire ce lavage</T>
        <T taille={15} couleur={c.gris}>{[l.prestation.trim(), l.vehicule].filter(Boolean).join(" · ")}</T>
        <T taille={14} couleur={c.gris}>{`Dernier passage ${ilYa(l.dateHeure)}`}</T>
      </View>
      <ChevronRight color={c.encre} size={20} />
    </Touche>
  );
}

/** Sans cette carte, un client ne retrouverait pas son direct. */
function Prochain({ lavage: l }: { lavage: Lavage }) {
  const direct = enDirect(l);
  return (
    <Touche onPress={() => ouvrirLavage(l)} style={{ flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: c.nuit, borderRadius: rayon.photo, padding: 20 }}>
      <View style={{ flex: 1, gap: 3 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 7 }}>
          {direct && <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.accentClair }} />}
          <T poids="demi" taille={14} couleur={c.accentClair}>{direct ? "En direct" : l.acompteAPayer ? "Acompte à payer" : "Prochain lavage"}</T>
        </View>
        <T poids="gras" taille={20} couleur="#fff">{direct ? (l.statut === "EN_ROUTE" ? "Votre opérateur est en route" : "Suivre ma prestation") : `${jourLong(l.dateHeure)}, ${heure(l.dateHeure)}`}</T>
        <T taille={15} couleur={c.grisNuit}>{[l.prestation.trim(), l.vehicule].filter(Boolean).join(" · ")}</T>
      </View>
      <ChevronRight color="#fff" size={22} />
    </Touche>
  );
}
