import { router, usePathname } from "expo-router";
import { StatusBar } from "expo-status-bar";
import ArrowRight from "lucide-react-native/icons/arrow-right";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import MapPin from "lucide-react-native/icons/map-pin";
import User from "lucide-react-native/icons/user";
import { useState } from "react";
import { Image, Pressable, RefreshControl, ScrollView, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { heure, jourLong } from "@/lib/format";
import { desPrix, prix, promotionEnCours, surtitre } from "@/lib/offre";
import { useRequete } from "@/lib/requete";
import { useSession } from "@/lib/session";
import { cc, policeClient } from "@/lib/theme";
import type { AccueilClient, Catalogue, Lavage, Prestation } from "@/lib/types";
import { Etat, T } from "@/ui/base";
import { enDirect, ouvrirLavage } from "@/ui/Lavages";
import { Halo, Reflet } from "@/ui/Reflet";

export default function Accueil() {
  const { compte } = useSession();
  const marges = useSafeAreaInsets();
  const devant = usePathname() === "/client";
  const { donnees: catalogue, erreur, recharger } = useRequete<Catalogue>("/api/reservation/catalogue");
  const { donnees: d, recharger: relire } = useRequete<AccueilClient>(compte ? "/api/client/accueil" : null);
  const [adresse, setAdresse] = useState("");
  const [tire, setTire] = useState(false);
  const prochain = d?.aVenir.find(enDirect) ?? d?.aVenir[0];
  const promotion = catalogue && promotionEnCours(catalogue);
  const formules = catalogue ? [...catalogue.prestations].sort((a, b) => Number(b.plusChoisie) - Number(a.plusChoisie)) : [];
  const chercher = () => {
    const q = adresse.trim();
    router.push(q ? `/client/reserver?adresse=${encodeURIComponent(q)}` : "/client/reserver");
  };
  const actualiser = async () => {
    setTire(true);
    await Promise.all([recharger(), relire()]);
    setTire(false);
  };

  return (
    <View style={{ flex: 1, backgroundColor: cc.fond }}>
      {devant && <StatusBar style="light" />}
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 28 }} refreshControl={<RefreshControl refreshing={tire} onRefresh={() => void actualiser()} tintColor={cc.lavande} />}>
        {/* Le noir se prolonge quand on tire la page vers le bas. */}
        <View style={{ position: "absolute", top: -600, left: 0, right: 0, height: 620, backgroundColor: cc.nuit }} />
        <View style={{ backgroundColor: cc.nuit, borderBottomLeftRadius: 28, borderBottomRightRadius: 28, overflow: "hidden", paddingTop: marges.top + 14, paddingHorizontal: 20, paddingBottom: 26 }}>
          <Halo cx={0.95} cy={0.12} rayon={0.6} force={0.5} />
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Image source={require("../../../../assets/logo.png")} style={{ width: 66, height: 54, marginLeft: -2 }} resizeMode="contain" accessibilityLabel="X Detailing" />
            <Pressable onPress={() => router.push("/client/profil")} accessibilityRole="button" accessibilityLabel="Mon profil" style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: "#0E0A16", borderWidth: 1, borderColor: "#241C33", alignItems: "center", justifyContent: "center" }}><User color="#fff" size={19} /></Pressable>
          </View>
          <T poids="tresGras" taille={29} couleur="#fff" style={{ marginTop: 20, letterSpacing: -0.5, lineHeight: 35 }} accessibilityRole="header">{"Votre voiture lavée,\nlà où elle est garée."}</T>
          <T couleur="#A29DAE" taille={15} style={{ marginTop: 8, lineHeight: 22 }}>On vient chez vous ou au travail, avec un camion 100 % autonome.</T>
          <View style={{ flexDirection: "row", alignItems: "center", backgroundColor: "#fff", borderRadius: 18, padding: 8, paddingLeft: 17, marginTop: 20, gap: 12 }}>
            <MapPin color={cc.violet} size={20} />
            <TextInput value={adresse} onChangeText={setAdresse} onSubmitEditing={chercher} returnKeyType="go" placeholder="Où est garé votre véhicule ?" placeholderTextColor="#77737F" accessibilityLabel="Où est garé votre véhicule ?" maxFontSizeMultiplier={1.3} style={{ flex: 1, minWidth: 0, fontFamily: policeClient.normal, fontSize: 15.5, color: cc.encre, paddingVertical: 10 }} />
            <Pressable onPress={chercher} accessibilityRole="button" accessibilityLabel="Réserver à cette adresse" style={{ width: 44, height: 44, borderRadius: 13, alignItems: "center", justifyContent: "center" }}>
              <Reflet rayon={13} />
              <ArrowRight color="#fff" size={20} />
            </Pressable>
          </View>
          <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 16, rowGap: 6, marginTop: 20 }}>
            {["Produits pro", "Photos avant/après", "Eau et matériel fournis"].map((t) => <T key={t} taille={13.5} couleur="#C9C5D3">{t}</T>)}
          </View>
        </View>

        <View style={{ paddingHorizontal: 20, paddingTop: 22, gap: 22 }}>
          {prochain && <Prochain lavage={prochain} />}
          <Etat erreur={erreur} vide={!catalogue} reessayer={() => void recharger()} />
          {catalogue && promotion && (
            <Pressable onPress={() => router.push("/client/reserver")} accessibilityRole="button" style={{ flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: cc.violetPale, borderWidth: 1, borderColor: cc.bordPale, borderRadius: 18, padding: 17 }}>
              <View style={{ flex: 1, gap: 2 }}>
                <T poids="gras" taille={12.5} couleur={cc.violet} style={{ letterSpacing: 1.1 }}>{promotion.nom.toUpperCase()}</T>
                <T poids="gras" taille={16.5}>{`${promotion.valeur} sur ${promotion.partout ? "toutes les formules" : "certaines formules"}`}</T>
                {catalogue.zone.offertKm > 0 && <T taille={13.5} couleur={cc.gris}>{`Déplacement offert jusqu'à ${catalogue.zone.offertKm} km`}</T>}
              </View>
              {/^−\d+ %$/.test(promotion.valeur) && <T poids="gras" taille={31} couleur={cc.violet}>{promotion.valeur.replace(" ", "")}</T>}
            </Pressable>
          )}
        </View>

        {catalogue && (
          <>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 20, marginTop: 26 }}>
              <T poids="gras" taille={20} accessibilityRole="header">Nos formules</T>
              <Pressable onPress={() => router.push("/client/reserver")} hitSlop={12} accessibilityRole="button"><T poids="gras" taille={14.5} couleur={cc.violet}>Réserver</T></Pressable>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 20, gap: 12 }}>
              {formules.map((p, i) => <CarteFormule key={p.packId} formule={p} nuit={i === 0} />)}
            </ScrollView>
            <T poids="gras" taille={20} style={{ marginHorizontal: 20, marginTop: 28, marginBottom: 4 }} accessibilityRole="header">Comment ça marche</T>
            {[
              ["Réservez en 1 minute", `Formule, adresse et créneau. Acompte de ${Math.round(catalogue.tauxAcompte * 100)} % pour bloquer la date.`],
              ["On vient à vous", "Suivez le camion en direct jusqu'à votre adresse."],
              ["Une voiture nette", "Photos avant/après, solde réglé sur place, facture par e-mail."],
            ].map(([titre, texte], i) => (
              <View key={titre} style={{ flexDirection: "row", gap: 14, paddingHorizontal: 20, marginTop: 16 }}>
                <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: cc.nuit, alignItems: "center", justifyContent: "center" }}><T poids="gras" taille={14} couleur={cc.lavande}>{String(i + 1)}</T></View>
                <View style={{ flex: 1 }}>
                  <T poids="gras" taille={16}>{titre}</T>
                  <T taille={14.5} couleur={cc.gris}>{texte}</T>
                </View>
              </View>
            ))}
          </>
        )}
      </ScrollView>
    </View>
  );
}

function CarteFormule({ formule: p, nuit }: { formule: Prestation; nuit: boolean }) {
  const { prix: net, prixPlein, plusieurs } = desPrix(p);
  const dessus = p.plusChoisie ? "La plus choisie" : surtitre(p);
  return (
    <Pressable onPress={() => router.push(`/client/reserver?pack=${encodeURIComponent(p.packId)}`)} accessibilityRole="button" style={({ pressed }) => ({ width: 172, minHeight: 176, borderRadius: 18, padding: 17, borderWidth: 1, borderColor: nuit ? cc.nuit : cc.trait, backgroundColor: nuit ? cc.nuit : cc.carte, opacity: pressed ? 0.85 : 1 })}>
      {!!dessus && <T poids="gras" taille={11.5} couleur={nuit ? cc.lavande : cc.violet} style={{ letterSpacing: 1, marginBottom: 6 }}>{dessus.toUpperCase()}</T>}
      <T poids="gras" taille={17} couleur={nuit ? "#fff" : cc.encre} style={{ lineHeight: 22 }}>{p.titre}</T>
      <View style={{ flex: 1 }} />
      <T taille={13} couleur={nuit ? "#A29DAE" : cc.gris} style={{ marginTop: 12, marginBottom: 8 }}>{p.duree}</T>
      <View style={{ flexDirection: "row", alignItems: "baseline", flexWrap: "wrap", columnGap: 5 }}>
        {prixPlein > net && <T taille={13} couleur={nuit ? "#A29DAE" : cc.gris} style={{ textDecorationLine: "line-through" }}>{prix(prixPlein)}</T>}
        <T poids="gras" taille={16} couleur={nuit ? "#fff" : cc.encre}>{`${plusieurs ? "dès " : ""}${prix(net)}`}</T>
      </View>
    </Pressable>
  );
}

/** Absent de la vidéo : sans lui, un client ne retrouverait pas son direct. */
function Prochain({ lavage: l }: { lavage: Lavage }) {
  const direct = enDirect(l);
  return (
    <Pressable onPress={() => ouvrirLavage(l)} accessibilityRole="button" style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: cc.nuit, borderRadius: 18, padding: 17, opacity: pressed ? 0.85 : 1 })}>
      <View style={{ flex: 1, gap: 2 }}>
        <T poids="gras" taille={12.5} couleur={cc.lavande} style={{ letterSpacing: 1.1 }}>{direct ? "EN DIRECT" : l.acompteAPayer ? "ACOMPTE À PAYER" : "PROCHAIN LAVAGE"}</T>
        <T poids="gras" taille={16.5} couleur="#fff">{direct ? (l.statut === "EN_ROUTE" ? "Votre opérateur est en route" : "Suivre ma prestation") : `${jourLong(l.dateHeure)}, ${heure(l.dateHeure)}`}</T>
        <T taille={13.5} couleur="#A29DAE">{[l.prestation, l.vehicule].filter(Boolean).join(" · ")}</T>
      </View>
      <ChevronRight color="#fff" size={20} />
    </Pressable>
  );
}
