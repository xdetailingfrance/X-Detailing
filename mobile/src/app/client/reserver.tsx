import { Image } from "expo-image";
import { router, Stack, useLocalSearchParams } from "expo-router";
import Calendar from "lucide-react-native/icons/calendar";
import Check from "lucide-react-native/icons/check";
import ChevronDown from "lucide-react-native/icons/chevron-down";
import Lock from "lucide-react-native/icons/lock";
import MapPin from "lucide-react-native/icons/map-pin";
import Minus from "lucide-react-native/icons/minus";
import Plus from "lucide-react-native/icons/plus";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Animated, BackHandler, Linking, Platform, Pressable, ScrollView, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { avertir } from "@/lib/actions";
import { api, BASE, ErreurApi } from "@/lib/api";
import { cleJour, decalerJour, euros, jourLong, midi, moisAnnee, morceauxJour } from "@/lib/format";
import { marqueEtModele, prix, promotionEnCours } from "@/lib/offre";
import { annulerRappel } from "@/lib/notifications";
import { ouvrirPaiement } from "@/lib/paiement";
import { useRequete } from "@/lib/requete";
import { useSession } from "@/lib/session";
import { c, rayon } from "@/lib/theme";
import { vibrer } from "@/lib/vibrer";
import { CATEGORIES, type AccueilClient, type Catalogue, type Categorie, type Lieu } from "@/lib/types";
import { Bouton, BoutonIcone, Champ, Encart, Etat, Page, Pastille, Puce, Puces, retour, Squelette, T, Touche } from "@/ui/base";
import { ChampAdresse, ecrireLieu, lireLieu } from "@/ui/ChampAdresse";
import { Case, EnTeteEtape, TitrePage } from "@/ui/client";
import { Attente, Silhouette } from "@/ui/dessins";
import { ListeAttente } from "@/ui/ListeAttente";
import { photoFormule } from "@/ui/photos-maison";

/** Les états de la vidéo. Celui qui a son option dans la grille en prend le prix ; les autres sont signalés à l'opérateur. */
const ETATS = [
  { nom: "Sable", motif: /sable/i },
  { nom: "Poils d'animaux", motif: /poils?/i },
  { nom: "Moisissure", motif: /moisi/i },
  { nom: "Taches", motif: /t[âa]ches?/i },
] as const;
const LIEUX = ["Domicile", "Bureau", "Parking"] as const;
const nomCategorie = (k: Categorie | null) => (k === "SUV" ? "SUV / 4x4" : (CATEGORIES.find((x) => x.valeur === k)?.libelle ?? ""));
const ecrireHeure = (h: string) => h.replace(/^0/, "");
type Trajet = { cle: string; frais: number; km: number | null; note: string | null; refus: boolean; secteur: string | null };
const RIEN: AccueilClient = { aVenir: [], historique: [], adresses: [], vehicules: [] };

const nomVehicule = (v?: AccueilClient["vehicules"][number]) => [v?.marque, v?.modele].filter(Boolean).join(" ");

export default function Reserver() {
  const { compte } = useSession();
  const [visiteur] = useState(!compte);
  const { donnees: catalogue, erreur, recharger } = useRequete<Catalogue>("/api/reservation/catalogue", true);
  const { donnees: passe, erreur: erreurPasse, recharger: relire } = useRequete<AccueilClient>(compte ? "/api/client/accueil" : null);
  // Un client connu repart de son dernier lavage : on attend de l'avoir lu. Un
  // visiteur commence tout de suite, et garde sa saisie en ouvrant son compte.
  if (!catalogue || (!passe && !visiteur)) {
    return <Page barre={<EnTeteEtape rang={1} total={5} retour={retour} />}><Etat erreur={erreur ?? erreurPasse} vide reessayer={() => { void recharger(); void relire(); }} /></Page>;
  }
  return <Parcours catalogue={catalogue} passe={passe ?? RIEN} connecte={!!compte} />;
}

function Parcours({ catalogue, passe, connecte }: { catalogue: Catalogue; passe: AccueilClient; connecte: boolean }) {
  const { compte } = useSession();
  const params = useLocalSearchParams<{ pack?: string; adresse?: string; categorie?: Categorie; vehicule?: string }>();
  const marges = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const categories = CATEGORIES.filter((k) => catalogue.prestations.some((p) => p.tarifs.some((t) => t.categorie === k.valeur)));
  const dernier = passe.vehicules[0];
  const miennes = passe.vehicules.filter((v) => nomVehicule(v) && categories.some((k) => k.valeur === v.categorie));
  const connues = passe.adresses.filter((a): a is Lieu => !!a.codePostal);
  const [etape, setEtape] = useState(1);
  const [categorie, setCategorie] = useState<Categorie>(categories.find((k) => k.valeur === params.categorie)?.valeur ?? dernier?.categorie ?? categories[0]?.valeur ?? "CITADINE");
  const [vehicule, setVehicule] = useState(params.vehicule ?? nomVehicule(dernier));
  const [etats, setEtats] = useState<string[]>([]);
  const [choixPack, setChoixPack] = useState(params.pack ?? "");
  const [quantites, setQuantites] = useState<Record<string, number>>({});
  const [voirOptions, setVoirOptions] = useState(false);
  const [lieu, setLieu] = useState<Lieu | null>(params.adresse ? lireLieu(params.adresse) : (connues[0] ?? null));
  const [texteLieu, setTexteLieu] = useState(params.adresse ?? (connues[0] ? ecrireLieu(connues[0]) : ""));
  const [type, setType] = useState<(typeof LIEUX)[number]>("Domicile");
  const [trajet, setTrajet] = useState<Trajet | null>(null);
  const [jour, setJour] = useState(() => decalerJour(cleJour(), 1));
  const [heure, setHeure] = useState("");
  const [code, setCode] = useState<Remise | null>(null);
  const [precisions, setPrecisions] = useState("");
  const [enCours, setEnCours] = useState(false);
  const [paiement, setPaiement] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const verrou = useRef(false);

  const formules = catalogue.prestations.flatMap((p) => {
    const tarif = p.tarifs.find((t) => t.categorie === categorie);
    return tarif ? [{ ...p, tarif }] : [];
  });
  const formule = formules.find((p) => p.packId === choixPack) ?? formules[0];
  const promotion = promotionEnCours(catalogue);
  const secteur = trajet?.secteur;
  const { donnees: libres, erreur: erreurCreneaux, recharger: relireCreneaux } = useRequete<{ creneaux: string[] }>(
    etape === 4 && formule ? `/api/reservation/creneaux?packId=${encodeURIComponent(formule.packId)}&jour=${jour}${secteur ? `&secteur=${secteur}` : ""}` : null
  );

  // L'état choisi à l'étape 1 vaut l'option du même nom ; elle n'est pas proposée deux fois.
  const optionDe = (motif: RegExp) => catalogue.options.find((o) => motif.test(o.nom) && o.quantiteMax <= 1);
  const signales = ETATS.filter((e) => etats.includes(e.nom)).map((e) => ({ nom: e.nom, option: optionDe(e.motif) }));
  const reservees = new Set(ETATS.map((e) => optionDe(e.motif)?.id));
  const autresOptions = catalogue.options.filter((o) => !reservees.has(o.id));
  const choisies = [
    ...signales.flatMap((e) => (e.option ? [{ ...e.option, n: 1 }] : [])),
    ...autresOptions.flatMap((o) => (quantites[o.id] ? [{ ...o, n: quantites[o.id]! }] : [])),
  ];
  const supplements = choisies.reduce((t, o) => t + o.prix * o.n, 0);
  const prestations = (formule?.tarif.prix ?? 0) + supplements;

  const cleLieu = lieu ? ecrireLieu(lieu) : "";
  const route = trajet?.cle === cleLieu ? trajet : null;
  // Comme le serveur : sur le prix déjà en promotion, options comprises, hors route.
  const remise = code ? Math.round(prestations * code.pourcent) / 100 : 0;
  const total = Math.round((prestations - remise + (route?.frais ?? 0)) * 100) / 100;
  const acompte = Math.round(total * catalogue.tauxAcompte * 100) / 100;

  /** Frais de route, dès que l'adresse est connue : hors zone, on le dit tout de suite. */
  const mesurer = useCallback(async (l: Lieu): Promise<Trajet> => {
    const base: Trajet = { cle: ecrireLieu(l), frais: 0, km: null, note: null, refus: false, secteur: null };
    let t: Trajet;
    try {
      const r = await api<{ distanceKm: number; frais: number | null; horsBareme: boolean; distanceMaxKm: number | null; secteur?: string }>("/api/reservation/deplacement", { corps: l, sansSession: true });
      t = r.horsBareme
        ? { ...base, refus: true }
        : { ...base, frais: r.frais ?? 0, km: r.distanceKm, secteur: r.secteur ?? null };
    } catch (e) {
      // Adresse inconnue (404) ou calcul en panne (503) : comme sur le site,
      // cela ne bloque pas, mais le récapitulatif le dit.
      if (!(e instanceof ErreurApi && (e.statut === 404 || e.statut === 503))) throw e;
      t = { ...base, note: `${e.message} Les frais de déplacement seront confirmés avec vous.` };
    }
    setTrajet(t);
    return t;
  }, []);
  // En panne de réseau, « Continuer » refera le calcul et dira l'erreur.
  const depart = useRef(lieu);
  useEffect(() => {
    if (depart.current) mesurer(depart.current).catch(() => {});
  }, [mesurer]);

  const choisirLieu = (l: Lieu) => {
    setErreur(null);
    setLieu(l);
    setTexteLieu(ecrireLieu(l));
    mesurer(l).catch(() => {});
  };
  const validerLieu = async () => {
    const l = lieu ?? lireLieu(texteLieu);
    if (!l) {
      setErreur("Choisissez votre adresse dans la liste, ou écrivez-la en entier : 12 rue des Fleurs, 33000 Bordeaux.");
      return false;
    }
    if (!lieu) {
      setLieu(l);
      setTexteLieu(ecrireLieu(l));
    }
    const r = trajet?.cle === ecrireLieu(l) ? trajet : await mesurer(l);
    return !r.refus;
  };

  const reserver = async () => {
    if (!formule || !lieu) return;
    if (!connecte) {
      router.push("/inscription");
      return;
    }
    const sansOption = signales.filter((e) => !e.option).map((e) => e.nom.toLowerCase());
    setPaiement(true);
    try {
      const r = await api<{ id: string; paiement?: { url: string | null } }>("/api/client/reservations", {
        corps: {
          packId: formule.packId, categorie, ...marqueEtModele(vehicule), ...lieu, jour, heure,
          precisions: [`Lieu : ${type.toLowerCase()}.`, sansOption.length > 0 && `État signalé : ${sansOption.join(", ")}.`, precisions.trim()].filter(Boolean).join(" "),
          codePromo: code?.code,
          optionIds: choisies.flatMap((o) => Array<string>(o.n).fill(o.id)),
        },
      });
      void annulerRappel().catch(() => {});
      // La feuille « Paiement en cours » reste derrière la page de Stripe.
      if (r.paiement?.url) await ouvrirPaiement(r.paiement.url).catch(() => {});
      router.replace(`/client/lavage/${r.id}?nouveau=1`);
    } catch (e) {
      if (e instanceof ErreurApi && e.statut === 409) {
        // Pris par quelqu'un d'autre entre-temps : retour aux créneaux.
        setHeure("");
        setEtape(4);
        void relireCreneaux();
      }
      avertir("Réservation impossible", e instanceof Error ? e.message : undefined);
    } finally {
      setPaiement(false);
    }
  };

  const pret = [!!texteLieu.trim(), !!categorie, !!formule, !!heure, true][etape - 1]!;
  const suite = async () => {
    if (!pret || verrou.current) return;
    verrou.current = true;
    setErreur(null);
    setEnCours(true);
    try {
      if (etape === 5) await reserver();
      else if (etape !== 1 || (await validerLieu())) setEtape(etape + 1);
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "Une erreur est survenue.");
    } finally {
      verrou.current = false;
      setEnCours(false);
    }
  };
  const precedent = () => {
    if (paiement) return;
    setErreur(null);
    if (etape > 1) setEtape(etape - 1);
    else retour();
  };
  // Le geste et la touche de retour reculent d'une étape, sans perdre la saisie.
  const reculer = useRef(precedent);
  useEffect(() => {
    reculer.current = precedent;
  });
  useEffect(() => {
    const ecoute = BackHandler.addEventListener("hardwareBackPress", () => {
      reculer.current();
      return true;
    });
    return () => ecoute.remove();
  }, []);

  return (
    <View style={{ flex: 1, backgroundColor: c.fond }}>
      <Stack.Screen options={{ gestureEnabled: etape === 1 && !paiement }} />
      <Page
        key={etape}
        barre={<EnTeteEtape rang={etape} total={5} retour={precedent} />}
        pied={etape === 1 && route?.refus ? undefined : (
          <>
            {etape === 3 && formule && (
              <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }}>
                <T couleur={c.gris} taille={15} style={{ flex: 1 }} numberOfLines={1}>{choisies.length > 0 ? `${formule.titre} + ${choisies.map((o) => o.nom.toLowerCase()).join(", ")}` : formule.titre}</T>
                <T poids="gras" taille={15}>{prix(prestations)}</T>
              </View>
            )}
            {etape === 5 && !connecte && <T taille={14} couleur={c.gris} style={{ textAlign: "center" }}>Dernière étape avant de payer : votre compte. Votre réservation vous attend ici.</T>}
            <Bouton enCours={enCours} inactif={!pret} icone={etape === 5 ? Lock : undefined} onPress={() => void suite()}>
              {etape === 1 ? (texteLieu.trim() ? "Continuer" : "Indiquez l'adresse") : etape === 2 ? "Voir les formules" : etape === 3 ? "Choisir mon créneau" : etape === 4 ? (heure ? "Continuer" : "Choisissez une heure") : catalogue.paiementEnLigne ? `Bloquer l'acompte · ${euros(acompte)}` : "Réserver"}
            </Bouton>
          </>
        )}
      >
        <Arrivee>
        {etape === 1 && (
          <>
            <TitrePage>Où est la voiture ?</TitrePage>
            <ChampAdresse texte={texteLieu} choisi={!!lieu} connues={connues} onChoix={choisirLieu} onTexte={(t) => { setTexteLieu(t); setLieu(null); setErreur(null); }} />
            {erreur && <Encart ton="rouge">{erreur}</Encart>}
            {lieu && route?.refus ? <ListeAttente key={cleLieu} lieu={lieu} email={compte?.email} /> : (
              <>
                {route && (
                  <T poids="demi" taille={14} couleur={route.note || route.frais > 0 ? c.encre : c.vert} accessibilityLiveRegion="polite">
                    {route.note ? "Déplacement à confirmer avec vous" : route.frais > 0 ? `On vient chez vous. Déplacement : ${prix(route.frais)} (${Math.round(route.km ?? 0)} km)` : "On vient chez vous. Déplacement offert"}
                  </T>
                )}
                <View style={{ flexDirection: "row", gap: 9 }}>
                  {LIEUX.map((l) => <Case key={l} actif={type === l} label={l} onPress={() => setType(l)} style={{ flex: 1, height: 48 }}><T poids="demi" taille={14}>{l}</T></Case>)}
                </View>
              </>
            )}
          </>
        )}

        {etape === 2 && (
          <>
            <TitrePage>Quel véhicule on bichonne ?</TitrePage>
            {miennes.length > 1 && (
              <Puces defile>
                {miennes.map((v) => <Puce key={`${v.categorie}${nomVehicule(v)}`} actif={v.categorie === categorie && nomVehicule(v) === vehicule.trim()} onPress={() => { setCategorie(v.categorie); setVehicule(nomVehicule(v)); }}>{nomVehicule(v)}</Puce>)}
              </Puces>
            )}
            <View style={{ flexDirection: "row", flexWrap: "wrap", margin: -5 }}>
              {categories.map((k) => (
                <View key={k.valeur} style={{ width: "33.333%", padding: 5 }}>
                  <Case actif={categorie === k.valeur} label={nomCategorie(k.valeur)} onPress={() => setCategorie(k.valeur)} style={{ height: 108, gap: 6 }}>
                    <Silhouette categorie={k.valeur} couleur={categorie === k.valeur ? c.encre : c.gris} fond={categorie === k.valeur ? c.fond : c.surface} />
                    <T poids="demi" taille={15}>{nomCategorie(k.valeur)}</T>
                  </Case>
                </View>
              ))}
            </View>
            <View style={{ marginTop: 6 }}><Champ nom="Marque et modèle" placeholder="Ex. Peugeot 208" value={vehicule} onChangeText={setVehicule} maxLength={80} autoCapitalize="words" autoCorrect={false} /></View>
            <T poids="moyen" taille={14} style={{ marginTop: 6 }}>État particulier ?</T>
            <Puces>
              {ETATS.map((e) => <Puce key={e.nom} actif={etats.includes(e.nom)} onPress={() => setEtats((l) => (l.includes(e.nom) ? l.filter((x) => x !== e.nom) : [...l, e.nom]))}>{e.nom}</Puce>)}
              <Puce actif={etats.length === 0} onPress={() => setEtats([])}>Rien de spécial</Puce>
            </Puces>
            <T taille={14} couleur={c.gris}>
              {signales.some((e) => e.option)
                ? `Supplément compris dans votre prix : ${signales.flatMap((e) => (e.option ? [`${e.nom.toLowerCase()} ${prix(e.option.prix)}`] : [])).join(", ")}.`
                : "Sable, poils ou moisissure demandent plus de temps : un supplément peut s'appliquer, on vous prévient avant."}
            </T>
          </>
        )}

        {etape === 3 && (
          <>
            <TitrePage detail={[promotion?.partout && `${promotion.valeur} déjà appliqués`, `tarif ${nomCategorie(categorie).toLowerCase().replace("suv", "SUV")}`].filter(Boolean).join(" · ")}>Choisissez votre formule</TitrePage>
            {formules.map((p) => {
              const actif = p.packId === formule?.packId;
              const points = p.lignes.filter((l) => l.type !== "texte");
              return (
                <Touche key={p.packId} onPress={() => { vibrer.choix(); setChoixPack(p.packId); setHeure(""); }} accessibilityRole="radio" accessibilityState={{ checked: actif }} style={{ borderRadius: rayon.photo, borderWidth: 2, borderColor: actif ? c.encre : c.trait, padding: 14 }}>
                  <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 14 }}>
                    {width >= 350 && <Image {...photoFormule(p.titre)} style={{ width: 64, height: 64, borderRadius: rayon.surface, backgroundColor: c.surface }} contentFit="cover" />}
                    <View style={{ flex: 1, gap: 3 }}>
                      <T poids="gras" taille={17}>{p.titre.trim()}</T>
                      <T taille={15} couleur={c.gris}>{p.duree}</T>
                      {p.plusChoisie && <T poids="demi" taille={13} couleur={c.accent}>La plus choisie</T>}
                    </View>
                    <View style={{ alignItems: "flex-end" }}>
                      {p.tarif.prixPlein > p.tarif.prix && <T taille={13} couleur={c.gris} style={{ textDecorationLine: "line-through" }}>{prix(p.tarif.prixPlein)}</T>}
                      <T poids="gras" taille={18}>{prix(p.tarif.prix)}</T>
                    </View>
                  </View>
                  {actif && (points.length > 0 || !!p.accroche) && (
                    <View style={{ borderTopWidth: 1, borderColor: c.trait, marginTop: 13, paddingTop: 12, gap: 7 }}>
                      {points.length === 0 && <T taille={14}>{p.accroche}</T>}
                      {points.map((l, i) => l.type === "titre" ? <T key={i} poids="gras" taille={14}>{l.texte}</T> : (
                        <View key={i} style={{ flexDirection: "row", gap: 9 }}>
                          <View style={{ marginTop: 2 }}><Check color={c.encre} size={15} /></View>
                          <T taille={15} style={{ flex: 1 }}>{l.texte}</T>
                        </View>
                      ))}
                    </View>
                  )}
                </Touche>
              );
            })}
            {formules.length === 0 && <Encart>Aucune formule n&apos;est proposée pour ce type de véhicule. Appelez-nous.</Encart>}
            {autresOptions.length > 0 && formule && (
              <View style={{ borderWidth: 2, borderColor: c.trait, borderRadius: rayon.photo }}>
                <Pressable onPress={() => setVoirOptions(!voirOptions)} accessibilityRole="button" accessibilityState={{ expanded: voirOptions }} style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: 16 }}>
                  <T poids="demi">Ajouter des options</T>
                  <View style={{ transform: [{ rotate: voirOptions ? "180deg" : "0deg" }] }}><ChevronDown color={c.gris} size={19} /></View>
                </Pressable>
                {voirOptions && autresOptions.map((o) => {
                  const n = quantites[o.id] ?? 0;
                  const poser = (v: number) => setQuantites((q) => ({ ...q, [o.id]: v }));
                  return (
                    <View key={o.id} style={{ borderTopWidth: 1, borderColor: c.trait }}>
                      <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: n > 0 }} accessibilityLabel={`${o.nom}, ${prix(o.prix)}`} onPress={() => { vibrer.choix(); poser(n ? 0 : 1); }} style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 14 }}>
                        <CaseCochee faite={n > 0} />
                        <T taille={15} style={{ flex: 1 }}>{o.nom}</T>
                        <T poids="demi" taille={15}>{`${prix(o.prix)}${o.unite ? ` / ${o.unite}` : ""}`}</T>
                      </Pressable>
                      {n > 0 && o.quantiteMax > 1 && (
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 14, paddingBottom: 14 }}>
                          <BoutonIcone icone={Minus} label="Un de moins" onPress={() => poser(n - 1)} />
                          <T poids="gras" taille={17}>{String(n)}</T>
                          <BoutonIcone icone={Plus} label="Un de plus" onPress={() => poser(Math.min(o.quantiteMax, n + 1))} />
                        </View>
                      )}
                    </View>
                  );
                })}
              </View>
            )}
          </>
        )}

        {etape === 4 && (
          <>
            <TitrePage>Quel jour ?</TitrePage>
            <T poids="moyen" taille={14}>{moisAnnee(jour)}</T>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20 }} contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}>
              {Array.from({ length: catalogue.horizonJours + 1 }, (_, i) => decalerJour(cleJour(), i)).map((j) => {
                const { nom, numero } = morceauxJour(j);
                return (
                  <Case key={j} actif={j === jour} label={jourLong(midi(j))} onPress={() => { setJour(j); setHeure(""); }} style={{ width: 64, height: 72 }}>
                    <T taille={13} couleur={c.gris}>{`${nom}.`}</T>
                    <T poids="gras" taille={20}>{numero}</T>
                  </Case>
                );
              })}
            </ScrollView>
            <T poids="moyen" taille={14} style={{ marginTop: 8 }}>Heure d&apos;arrivée</T>
            {erreurCreneaux && <Encart ton="rouge">{erreurCreneaux}</Encart>}
            {!libres && !erreurCreneaux && <View accessible accessibilityLabel="Recherche des créneaux" style={{ flexDirection: "row", gap: 9 }}>{[0, 1, 2].map((i) => <Squelette key={i} style={{ flex: 1, height: 52, borderRadius: rayon.surface }} />)}</View>}
            {libres?.creneaux.length === 0 && <T couleur={c.gris}>Complet ce jour-là. Essayez un autre jour.</T>}
            <View style={{ flexDirection: "row", flexWrap: "wrap", margin: -4.5 }}>
              {libres?.creneaux.map((h) => (
                <View key={h} style={{ width: "33.333%", padding: 4.5 }}>
                  <Case actif={heure === h} label={ecrireHeure(h)} onPress={() => setHeure(h)} style={{ height: 52 }}><T poids="gras" taille={16}>{ecrireHeure(h)}</T></Case>
                </View>
              ))}
            </View>
          </>
        )}

        {etape === 5 && formule && lieu && (
          <>
            <TitrePage>On confirme ?</TitrePage>
            {erreur && <Encart ton="rouge">{erreur}</Encart>}
            <Image {...photoFormule(formule.titre)} style={{ width: "100%", height: 150, borderRadius: rayon.photo, backgroundColor: c.surface }} contentFit="cover" />
            <View style={{ gap: 9 }}>
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                <T poids="gras" taille={20} style={{ flexShrink: 1 }}>{formule.titre}</T>
                <Pastille ton="gris">{nomCategorie(categorie)}</Pastille>
              </View>
              <AvecIcone icone={<Calendar color={c.encre} size={17} />}>{`${jourLong(midi(jour))} · arrivée ${ecrireHeure(heure)}`}</AvecIcone>
              <AvecIcone icone={<MapPin color={c.encre} size={17} />}>{`${type} · ${ecrireLieu(lieu)}`}</AvecIcone>
            </View>
            <View style={{ gap: 10, borderTopWidth: 1, borderColor: c.trait, paddingTop: 16 }}>
              <LignePrix nom={formule.titre} valeur={euros(formule.tarif.prixPlein)} />
              {formule.tarif.prixPlein > formule.tarif.prix && (
                <LignePrix vert nom={promotion?.partout && /^−\d/.test(promotion.valeur) ? `${promotion.nom} ${promotion.valeur}` : (formule.promotion?.nom ?? "Remise")} valeur={`−${euros(formule.tarif.prixPlein - formule.tarif.prix)}`} />
              )}
              {choisies.map((o) => <LignePrix key={o.id} nom={o.n > 1 ? `${o.nom} × ${o.n}` : o.nom} valeur={euros(o.prix * o.n)} />)}
              {code && <LignePrix vert nom={`Code ${code.code} −${code.pourcent} %`} valeur={`−${euros(remise)}`} />}
              <LignePrix vert={!!route && !route.note && route.frais === 0} nom="Déplacement" valeur={!route || route.note ? "À confirmer" : route.frais ? euros(route.frais) : "Offert"} />
              <View style={{ borderTopWidth: 1, borderColor: c.trait, marginTop: 2, paddingTop: 11, flexDirection: "row", justifyContent: "space-between" }}>
                <T poids="gras" taille={17}>Total</T>
                <T poids="gras" taille={17}>{euros(total)}</T>
              </View>
              <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 10, backgroundColor: c.surface, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 12 }}>
                <T poids="gras" taille={15} style={{ flexShrink: 1 }}>{`Acompte bloqué (${Math.round(catalogue.tauxAcompte * 100)} %)`}</T>
                <T poids="gras" taille={15} couleur={c.encre}>{euros(acompte)}</T>
              </View>
              <LignePrix nom="Reste à régler sur place" valeur={euros(total - acompte)} />
            </View>
            {catalogue.paiementEnLigne && <T taille={14}>L&apos;acompte est débité seulement quand un laveur accepte. Sinon, vous ne payez rien.</T>}
            {route?.note && <Encart ton="jaune">{route.note}</Encart>}
            <CodePromo connecte={connecte} code={code} onCode={setCode} />
            <Champ placeholder="Une précision ? Code du portail, place…" value={precisions} onChangeText={setPrecisions} maxLength={350} />
            <T taille={13} couleur={c.gris}>
              Annulation gratuite jusqu&apos;à 24 h avant. Au-delà, l&apos;acompte reste acquis. Facture envoyée par e-mail. En réservant, vous acceptez les{" "}
              <T taille={13} poids="demi" couleur={c.encre} accessibilityRole="link" onPress={() => void Linking.openURL(`${BASE}/conditions-generales`)}>conditions générales</T>.
            </T>
          </>
        )}
        </Arrivee>
      </Page>
      {paiement && (
        <View accessibilityViewIsModal style={{ position: "absolute", inset: 0, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "flex-end" }}>
          <View style={{ backgroundColor: c.fond, borderTopLeftRadius: rayon.feuille, borderTopRightRadius: rayon.feuille, alignItems: "center", paddingTop: 10, paddingBottom: marges.bottom + 32, gap: 18 }}>
            <View style={{ width: 44, height: 4, borderRadius: 3, backgroundColor: c.surfaceForte, marginBottom: 2 }} />
            <Attente taille={54} trait={5} />
            <T poids="demi" taille={16} accessibilityLiveRegion="polite">Paiement en cours…</T>
          </View>
        </View>
      )}
    </View>
  );
}

/** L'étape arrive en douceur plutôt que d'un coup. */
function Arrivee({ children }: { children: ReactNode }) {
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(t, { toValue: 1, duration: 260, useNativeDriver: Platform.OS !== "web" }).start();
  }, [t]);
  return <Animated.View style={{ gap: 16, opacity: t, transform: [{ translateX: t.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) }] }}>{children}</Animated.View>;
}

type Remise = { code: string; pourcent: number };

/** Un compte est nécessaire : la remise vaut pour une première réservation. */
function CodePromo({ connecte, code, onCode }: { connecte: boolean; code: Remise | null; onCode: (r: Remise | null) => void }) {
  const [ouvert, setOuvert] = useState(false);
  const [saisie, setSaisie] = useState("");
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  if (!connecte) return <T taille={14} couleur={c.gris}>Un code promo ? Vous pourrez l&apos;ajouter ici, une fois votre compte créé.</T>;
  if (code) return <Bouton genre="accent" onPress={() => onCode(null)}>{`Retirer le code ${code.code}`}</Bouton>;
  if (!ouvert) return <Bouton genre="pale" onPress={() => setOuvert(true)}>Ajouter un code promo</Bouton>;
  const appliquer = async () => {
    if (!saisie.trim() || enCours) return;
    setEnCours(true);
    setErreur(null);
    try {
      onCode(await api<Remise>("/api/client/code-promo", { corps: { code: saisie } }));
      vibrer.succes();
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "Vérification impossible.");
    } finally {
      setEnCours(false);
    }
  };
  return (
    <View style={{ gap: 10 }}>
      <Champ nom="Code promo" value={saisie} onChangeText={(t) => { setSaisie(t); setErreur(null); }} autoCapitalize="characters" autoCorrect={false} maxLength={30} returnKeyType="done" onSubmitEditing={() => void appliquer()} />
      {erreur && <Encart ton="rouge">{erreur}</Encart>}
      <Bouton genre="pale" enCours={enCours} inactif={!saisie.trim()} onPress={() => void appliquer()}>Appliquer</Bouton>
    </View>
  );
}

const AvecIcone = ({ icone, children }: { icone: ReactNode; children: string }) => (
  <View style={{ flexDirection: "row", gap: 10 }}>
    <View style={{ marginTop: 2 }}>{icone}</View>
    <T taille={15} style={{ flex: 1 }}>{children}</T>
  </View>
);
const LignePrix = ({ nom, valeur, vert = false }: { nom: string; valeur: string; vert?: boolean }) => (
  <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }}>
    <T taille={15} couleur={c.gris} style={{ flexShrink: 1 }}>{nom}</T>
    <T taille={15} couleur={vert ? c.vert : c.encre}>{valeur}</T>
  </View>
);
const CaseCochee = ({ faite }: { faite: boolean }) => (
  <View style={{ width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: faite ? c.encre : c.inactif, backgroundColor: faite ? c.encre : c.fond, alignItems: "center", justifyContent: "center" }}>{faite && <Check color="#fff" size={15} />}</View>
);
