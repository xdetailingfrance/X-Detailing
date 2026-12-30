import { router, useLocalSearchParams } from "expo-router";
import Banknote from "lucide-react-native/icons/banknote";
import Check from "lucide-react-native/icons/check";
import CreditCard from "lucide-react-native/icons/credit-card";
import IconeLien from "lucide-react-native/icons/link";
import MapPin from "lucide-react-native/icons/map-pin";
import Navigation from "lucide-react-native/icons/navigation";
import Phone from "lucide-react-native/icons/phone";
import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, View } from "react-native";
import { appeler, avertir, confirmer, itineraire } from "@/lib/actions";
import { api, envoyerPhoto, ErreurApi } from "@/lib/api";
import { useBrouillon, type PhotoLocale } from "@/lib/brouillon";
import { duree, euros, finDe, heure, jourLong } from "@/lib/format";
import { useRequete } from "@/lib/requete";
import { c } from "@/lib/theme";
import { arreterPartage, demarrerPartage, partageActif } from "@/lib/trajet";
import type { Dossier } from "@/lib/types";
import { Barre, Bouton, Carte, Champ, Choix, Encart, Etat, Info, Ligne, Liste, Page, Pastille, Puce, Puces, Rubrique, T, Titre } from "@/ui/base";
import { GrillePhotos, vuesManquantes } from "@/ui/Photos";
import { imageSignature, Signature, signee, traceVide } from "@/ui/Signature";
import type { Tournee } from "../(onglets)/index";

const DEGATS = ["Rayure portière", "Jante abîmée", "Siège déchiré", "Pare-brise"];

const ETAPES = ["Arrivée", "Prestation", "Fin", "Paiement"];
function Progression({ rang, pro }: { rang: number; pro: boolean }) {
  const etapes = pro ? ETAPES.slice(0, 3) : ETAPES;
  return (
    <View style={{ flexDirection: "row", gap: 6 }} accessibilityLabel={`Étape ${rang + 1} sur ${etapes.length} : ${etapes[rang]}`}>
      {etapes.map((e, i) => (
        <View key={e} style={{ flex: 1, gap: 5 }}>
          <View style={{ height: 4, borderRadius: 2, backgroundColor: i <= rang ? c.accent : c.trait }} />
          <T taille={12} poids={i <= rang ? "demi" : "normal"} couleur={i <= rang ? c.encre : c.gris}>{e}</T>
        </View>
      ))}
    </View>
  );
}

const TITRES: Partial<Record<Dossier["statut"], string>> = {
  EN_ROUTE: "En route",
  CONTROLE: "Contrôle à l'arrivée",
  PHOTOS_AVANT: "Contrôle à l'arrivée",
  LAVAGE: "Prestation en cours",
  PHOTOS_APRES: "Fin de prestation",
  PAIEMENT: "Encaissement",
  TERMINE: "Prestation terminée",
};

export default function DossierOperateur() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { donnees: rdv, erreur, recharger } = useRequete<Dossier>(`/api/operateur/rendez-vous/${id}`);
  const { brouillon, courant, modifier, effacer } = useBrouillon(id);
  const [enCours, setEnCours] = useState<string | null>(null);
  const [trace, setTrace] = useState(traceVide);
  const [dessin, setDessin] = useState(false);
  const [partage, setPartage] = useState<{ actif: boolean; message: string | null }>({ actif: false, message: null });
  const verrou = useRef(false);
  const statut = rdv?.statut;
  // Une signature ne vaut que pour l'étape où elle a été donnée.
  const [etapeTrace, setEtapeTrace] = useState(statut);
  if (etapeTrace !== statut) {
    setEtapeTrace(statut);
    setTrace(traceVide);
  }

  /** Une seule opération à la fois : un double appui ne doit pas encaisser deux fois. */
  const executer = useCallback(
    async (nom: string, tache: () => Promise<void>) => {
      if (verrou.current) return;
      verrou.current = true;
      setEnCours(nom);
      try {
        await tache();
      } catch (e) {
        avertir("Action impossible", e instanceof Error ? e.message : "Réessayez.");
      } finally {
        // L'état affiché est toujours celui du serveur, même après un échec
        // au milieu d'un enchaînement.
        await recharger();
        verrou.current = false;
        setEnCours(null);
      }
    },
    [recharger]
  );
  const workflow = (type: string, corps: object = {}) => api(`/api/operateur/rendez-vous/${id}/workflow`, { corps: { type, ...corps } });

  // Chaque photo part dès qu'elle est prise : le client les voit arriver, et il
  // n'en reste plus à envoyer devant lui. L'une après l'autre, car deux dépôts
  // simultanés se refuseraient ; un échec la laisse au téléphone, et elle
  // repart avec l'étape suivante.
  const depots = useRef<Promise<void>>(Promise.resolve());
  const ajouterPhoto = (etape: "avant" | "apres", photo: PhotoLocale) => {
    void modifier((b) => ({ [etape]: [...b[etape], photo] }));
    depots.current = depots.current.then(async () => {
      if (!courant.current[etape].some((p) => p.id === photo.id)) return;
      try {
        await envoyerPhoto(id, etape, photo);
      } catch {
        return;
      }
      await recharger();
      await modifier((b) => ({ [etape]: b[etape].filter((p) => p.id !== photo.id) }));
    });
  };
  const supprimerPhoto = (etape: "avant" | "apres", cle: string) =>
    executer("photo", async () => {
      await depots.current;
      await workflow("SUPPRIMER_PHOTO", { etape, cle });
    });

  useEffect(() => {
    if (statut === "EN_ROUTE") void partageActif(id).then((actif) => setPartage((p) => ({ ...p, actif })));
    if (statut === "TERMINE") void effacer();
  }, [statut, id, effacer]);

  // Lien envoyé : c'est Stripe qui clôture. On regarde si c'est fait.
  const attendLien = statut === "PAIEMENT" && !!rdv?.lienPaiementEnvoyeAt;
  useEffect(() => {
    if (!attendLien) return;
    const t = setInterval(() => void recharger(), 8000);
    return () => clearInterval(t);
  }, [attendLien, recharger]);

  if (!rdv || !statut) {
    return (
      <Page barre={<Barre titre="Rendez-vous" />}>
        <Etat erreur={erreur} vide reessayer={() => void recharger()} />
      </Page>
    );
  }

  /** Envoie les photos en attente. Faux si l'opérateur préfère s'arrêter là. */
  const envoyerPhotos = async (etape: "avant" | "apres") => {
    await depots.current;
    for (const photo of [...courant.current[etape]]) {
      try {
        await envoyerPhoto(id, etape, photo);
      } catch (e) {
        if (e instanceof ErreurApi && e.statut === 401) throw e;
        const message = e instanceof Error ? e.message : "Envoi impossible.";
        // Bloqué devant un client, l'opérateur doit pouvoir continuer.
        return confirmer("Photos non envoyées", `${message}\n\nContinuer sans les photos restantes ? Elles ne seront pas au dossier.`, "Continuer sans", true);
      }
      await modifier((b) => ({ [etape]: b[etape].filter((p) => p.id !== photo.id) }));
    }
    return true;
  };
  const photosCompletes = async (etape: "avant" | "apres") => {
    await depots.current;
    const manquantes = vuesManquantes(courant.current[etape], etape === "avant" ? rdv.photosAvant : rdv.photosApres);
    return (
      manquantes.length === 0 ||
      confirmer("Photos manquantes", `Il manque : ${manquantes.join(", ")}. Elles servent de preuve en cas de litige.`, "Continuer quand même", true)
    );
  };

  const partir = () =>
    executer("partir", async () => {
      await workflow("DEMARRER_ROUTE");
      const message = await demarrerPartage(id);
      setPartage({ actif: !message, message });
    });
  const arriver = () =>
    executer("arriver", async () => {
      await workflow("CONFIRMER_ARRIVEE");
      await arreterPartage();
    });
  const commencer = () =>
    executer("commencer", async () => {
      if (!(await photosCompletes("avant"))) return;
      if (statut === "CONTROLE") {
        if (!rdv.signatureControleAt) await workflow("SIGNATURE_CONTROLE", { dataUrl: imageSignature(trace), degats: brouillon.degats ?? [] });
        await workflow("PASSER_PHOTOS_AVANT");
      }
      if (await envoyerPhotos("avant")) await workflow("PASSER_LAVAGE");
    });
  const finir = () =>
    executer("finir", async () => {
      if (!(await photosCompletes("apres"))) return;
      if (!(await envoyerPhotos("apres"))) return;
      if (!rdv.signatureFinAt) await workflow("SIGNATURE_FIN", { dataUrl: imageSignature(trace) });
      await workflow(rdv.pro ? "TERMINER_PRESTATION" : "PASSER_PAIEMENT");
    });
  const encaisser = async (mode: "CARTE" | "ESPECES") => {
    const moyen = mode === "CARTE" ? "par carte, sur votre terminal" : "en espèces";
    const alerte = attendLien ? "\n\nUn lien de paiement a déjà été envoyé : vérifiez que le client ne l'a pas utilisé." : "";
    if (!(await confirmer(`${euros(rdv.aEncaisser)} reçus ?`, `Confirmez que vous avez encaissé ${moyen}. La facture est émise aussitôt.${alerte}`, "Oui, encaissé"))) return;
    await executer(mode, async () => {
      await workflow("CHOISIR_MODE_PAIEMENT", { mode });
      await workflow("CONFIRMER_PAIEMENT");
    });
  };
  const envoyerLien = () =>
    executer("lien", async () => {
      await workflow("CHOISIR_MODE_PAIEMENT", { mode: "CARTE" });
      await workflow("ENVOYER_LIEN_PAIEMENT");
    });

  const faites = brouillon.faites ?? rdv.etapesFaites;
  const cocher = async (etape: string) => {
    const avant = courant.current.faites ?? rdv.etapesFaites;
    const etapesFaites = avant.includes(etape) ? avant.filter((x) => x !== etape) : [...avant, etape];
    await modifier(() => ({ faites: etapesFaites }));
    // Vu en direct par le client. Sans réseau, la coche reste ici, et la
    // prochaine renvoie toute la liste.
    await api(`/api/operateur/rendez-vous/${id}/direct`, { corps: { etapesFaites } }).catch(() => {});
  };
  const controle = statut === "CONTROLE" || statut === "PHOTOS_AVANT";
  const signatureDue = statut === "CONTROLE" && !rdv.signatureControleAt;
  const rang = controle ? 0 : statut === "LAVAGE" ? 1 : statut === "PHOTOS_APRES" ? 2 : statut === "PAIEMENT" ? 3 : -1;

  const pied =
    statut === "CONFIRME" ? <Bouton icone={Navigation} enCours={enCours === "partir"} onPress={() => void partir()}>Démarrer le trajet</Bouton>
    : statut === "EN_ROUTE" ? <Bouton icone={MapPin} enCours={enCours === "arriver"} onPress={() => void arriver()}>Je suis arrivé</Bouton>
    : controle ? <Bouton enCours={enCours === "commencer"} inactif={signatureDue && (!signee(trace) || brouillon.degats === null)} onPress={() => void commencer()}>Commencer la prestation</Bouton>
    : statut === "LAVAGE" ? <Bouton enCours={enCours === "terminer"} onPress={() => void executer("terminer", async () => void (await workflow("TERMINER_LAVAGE")))}>Terminer la prestation</Bouton>
    : statut === "PHOTOS_APRES" ? <Bouton enCours={enCours === "finir"} inactif={!rdv.signatureFinAt && !signee(trace)} onPress={() => void finir()}>{rdv.pro ? "Valider la prestation" : "Passer au paiement"}</Bouton>
    : undefined;

  return (
    <Page defile={!dessin} pied={pied} barre={<Barre titre={TITRES[statut] ?? "Rendez-vous"} />}>
      {erreur && <Etat erreur={erreur} vide={false} reessayer={() => void recharger()} />}
      {rang >= 0 && <Progression rang={rang} pro={rdv.pro} />}

      {(statut === "CONFIRME" || statut === "EN_ATTENTE" || statut === "ANNULE") && (
        <>
          {statut !== "CONFIRME" && <Encart ton="jaune">{statut === "ANNULE" ? "Ce rendez-vous est annulé." : "La direction doit confirmer ce rendez-vous avant votre départ."}</Encart>}
          <Fiche rdv={rdv} />
        </>
      )}

      {statut === "EN_ROUTE" && (
        <>
          <Carte style={{ gap: 4 }}>
            <T poids="demi" taille={14} couleur={c.gris}>{`Rendez-vous à ${heure(rdv.dateHeure)}`}</T>
            <T poids="gras" taille={28}>{rdv.client}</T>
            <T couleur={c.gris}>{rdv.adresse.adresse}</T>
            <T couleur={c.gris}>{[rdv.adresse.codePostal, rdv.adresse.ville].filter(Boolean).join(" ")}</T>
            {rdv.adresse.instructions && <T>{rdv.adresse.instructions}</T>}
          </Carte>
          {partage.actif ? (
            <Encart ton="vert">Votre position est partagée avec le client jusqu&apos;à votre arrivée.</Encart>
          ) : (
            <Encart ton="jaune">
              <View style={{ gap: 10 }}>
                <T couleur={c.jaune} taille={15}>{partage.message ?? "Votre position n'est pas partagée."}</T>
                <Bouton genre="pale" onPress={() => void demarrerPartage(id).then((message) => setPartage({ actif: !message, message }))}>Partager ma position</Bouton>
              </View>
            </Encart>
          )}
          <View style={{ flexDirection: "row", gap: 12 }}>
            <Bouton genre="pale" icone={Phone} style={{ flex: 1 }} onPress={() => void appeler(rdv.contact.telephone)}>Appeler</Bouton>
            <Bouton genre="pale" icone={Navigation} style={{ flex: 1 }} onPress={() => void itineraire(rdv.adresse)}>Waze / Plans</Bouton>
          </View>
          <Fiche rdv={rdv} court />
        </>
      )}

      {controle && (
        <>
          <Carte style={{ gap: 8 }}>
            <Info nom="Véhicule" valeur={[rdv.vehicule, rdv.immatriculation].filter(Boolean).join(" · ") || rdv.categorie.toLowerCase()} />
            <Info nom="Prestation" valeur={rdv.prestation} />
            {rdv.pro ? <Info nom="Règlement" valeur="Sur facture" /> : <Info nom="Total" valeur={euros(rdv.prixTotal)} />}
          </Carte>
          <GrillePhotos
            titre="Photos avant"
            chemin={`/api/photos/${id}/avant`}
            locales={brouillon.avant}
            envoyees={rdv.photosAvant}
            ajouter={(p) => ajouterPhoto("avant", p)}
            supprimer={(cle) => void supprimerPhoto("avant", cle)}
            retirer={(pid) => void modifier((b) => ({ avant: b.avant.filter((p) => p.id !== pid) }))}
          />
          {signatureDue ? (
            <>
              <Degats valeur={brouillon.degats} onChange={(degats) => void modifier(() => ({ degats }))} />
              <Signature titre={rdv.pro ? "Signature du responsable" : "Signature du client"} trace={trace} onChange={setTrace} onDessin={setDessin} />
              <T taille={14} couleur={c.gris}>
                {brouillon.degats === null
                  ? "Cochez les dégâts constatés, ou « Aucun », puis faites signer."
                  : "La signature vaut accord sur le véhicule, son état et le prix."}
              </T>
            </>
          ) : (
            <Encart ton="vert">{`Contrôle signé${rdv.degats.length ? `. Dégâts relevés : ${rdv.degats.join(", ")}.` : ", aucun dégât relevé."}`}</Encart>
          )}
        </>
      )}

      {statut === "LAVAGE" && (
        <>
          <Chrono rdv={rdv} />
          {rdv.etapes.length > 0 && (
            <>
              <Titre droite={<T poids="demi" taille={14} couleur={c.accent}>{`${rdv.etapes.filter((e) => faites.includes(e)).length} / ${rdv.etapes.length} fait`}</T>}>À faire</Titre>
              <Liste>
                {rdv.etapes.map((e) => {
                  const faite = faites.includes(e);
                  return (
                    <Pressable
                      key={e}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: faite }}
                      onPress={() => void cocher(e)}
                      style={{ flexDirection: "row", alignItems: "center", gap: 14, padding: 16 }}
                    >
                      <View style={{ width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: faite ? c.accent : c.inactif, backgroundColor: faite ? c.accent : "#fff", alignItems: "center", justifyContent: "center" }}>
                        {faite && <Check color="#fff" size={17} strokeWidth={3} />}
                      </View>
                      <T style={[{ flex: 1 }, faite && { color: c.gris }]}>{e}</T>
                    </Pressable>
                  );
                })}
              </Liste>
            </>
          )}
          {rdv.suitEnDirect && <MotAuClient rdv={rdv} enCours={enCours === "mot"} envoyer={(message, envoye) => executer("mot", async () => {
            await api(`/api/operateur/rendez-vous/${id}/direct`, { corps: { message } });
            envoye();
          })} />}
          <Supplement rdv={rdv} enCours={enCours === "supplement"} poser={(montant, motif) => executer("supplement", async () => void (await api(`/api/operateur/rendez-vous/${id}/supplement`, { corps: { montant, motif } })))} />
        </>
      )}

      {statut === "PHOTOS_APRES" && (
        <>
          <GrillePhotos
            titre="Photos après"
            chemin={`/api/photos/${id}/apres`}
            locales={brouillon.apres}
            envoyees={rdv.photosApres}
            ajouter={(p) => ajouterPhoto("apres", p)}
            supprimer={(cle) => void supprimerPhoto("apres", cle)}
            retirer={(pid) => void modifier((b) => ({ apres: b.apres.filter((p) => p.id !== pid) }))}
          />
          {rdv.signatureFinAt ? <Encart ton="vert">Fin de prestation signée.</Encart> : (
            <Signature titre={rdv.pro ? "Signature du responsable" : "Signature de fin"} trace={trace} onChange={setTrace} onDessin={setDessin} />
          )}
          <Encart>
            {rdv.pro
              ? `Rien à encaisser : la facture${rdv.prixHt != null ? ` de ${euros(rdv.prixHt)} HT` : ""} part à la société, réglable à échéance.`
              : "L'étape suivante est l'encaissement du solde sur place."}
          </Encart>
        </>
      )}

      {statut === "PAIEMENT" && (
        <>
          <View style={{ alignItems: "center", paddingVertical: 14, gap: 2 }}>
            <T couleur={c.gris} taille={16}>{`Reste à payer · ${rdv.client}`}</T>
            <T poids="gras" taille={48}>{euros(rdv.aEncaisser)}</T>
            {rdv.acompteRegle > 0 && <T couleur={c.gris} taille={14}>{`Acompte de ${euros(rdv.acompteRegle)} déjà réglé en ligne`}</T>}
          </View>
          {attendLien && <Encart>Lien de paiement envoyé au client. Cet écran se met à jour dès que le paiement est validé.</Encart>}
          <Liste>
            {[
              <Ligne key="l" icone={IconeLien} titre={attendLien ? "Renvoyer le lien de paiement" : "Envoyer un lien de paiement"} detail={enCours === "lien" ? "Envoi en cours…" : "Par SMS et e-mail, carte bancaire"} onPress={() => void envoyerLien()} />,
              <Ligne key="c" icone={CreditCard} titre="Carte sur mon terminal" detail={enCours === "CARTE" ? "Enregistrement…" : "Encaissez d'abord, puis confirmez ici"} onPress={() => void encaisser("CARTE")} />,
              <Ligne key="e" icone={Banknote} ton="vert" titre="Espèces" detail={enCours === "ESPECES" ? "Enregistrement…" : "Comptez, puis confirmez ici"} onPress={() => void encaisser("ESPECES")} />,
            ]}
          </Liste>
        </>
      )}

      {statut === "TERMINE" && <Termine rdv={rdv} />}
    </Page>
  );
}

function Fiche({ rdv, court = false }: { rdv: Dossier; court?: boolean }) {
  const acces = [
    rdv.contactSurPlace && `Contact sur place : ${rdv.contactSurPlace}`,
    rdv.emplacementCles && `Clés : ${rdv.emplacementCles}`,
    rdv.pretPour && `Prêt pour : ${rdv.pretPour}`,
    rdv.notes,
  ].filter(Boolean) as string[];
  return (
    <>
      {!court && (
        <View style={{ gap: 4 }}>
          <View style={{ alignSelf: "flex-start", marginBottom: 4 }}><Pastille ton={rdv.pro ? "orange" : "gris"}>{rdv.pro ? "Pro" : "Particulier"}</Pastille></View>
          <T poids="gras" taille={28}>{rdv.client}</T>
          <T couleur={c.gris}>{`${jourLong(rdv.dateHeure)}, ${heure(rdv.dateHeure)} à ${finDe(rdv.dateHeure, rdv.dureeMinutes)}`}</T>
        </View>
      )}
      <Rubrique>Prestation</Rubrique>
      <Carte style={{ gap: 10 }}>
        <Info nom="Formule" valeur={rdv.prestation} />
        <Info nom="Durée" valeur={duree(rdv.dureeMinutes)} />
        <Info nom="Véhicule" valeur={[rdv.vehicule, rdv.immatriculation].filter(Boolean).join(" · ") || rdv.categorie.toLowerCase()} />
        {rdv.pro ? <Info nom="Règlement" valeur="Sur facture" /> : <Info nom="À encaisser" valeur={euros(rdv.aEncaisser)} />}
      </Carte>
      {acces.length > 0 && (
        <>
          <Rubrique>À savoir</Rubrique>
          <Carte style={{ gap: 8 }}>{acces.map((a) => <T key={a}>{a}</T>)}</Carte>
        </>
      )}
      {!court && (
        <Liste>
          {[
            <Ligne key="a" icone={MapPin} titre={rdv.adresse.adresse} detail={[[rdv.adresse.codePostal, rdv.adresse.ville].filter(Boolean).join(" "), rdv.adresse.instructions].filter(Boolean).join("\n")} onPress={() => void itineraire(rdv.adresse)} />,
            <Ligne key="t" icone={Phone} titre={rdv.contact.telephone} detail={`Appeler ${rdv.contact.prenom}`} onPress={() => void appeler(rdv.contact.telephone)} />,
          ]}
        </Liste>
      )}
    </>
  );
}

function Degats({ valeur, onChange }: { valeur: string[] | null; onChange: (d: string[]) => void }) {
  const [autre, setAutre] = useState("");
  const liste = valeur ?? [];
  const basculer = (d: string) => onChange(liste.includes(d) ? liste.filter((x) => x !== d) : [...liste, d]);
  const ajouter = () => {
    const propre = autre.trim().slice(0, 60);
    if (propre && !liste.includes(propre)) onChange([...liste, propre]);
    setAutre("");
  };
  return (
    <View style={{ gap: 10 }}>
      <T poids="gras" taille={17}>Dégâts déjà présents</T>
      <Puces>
        <Puce actif={valeur !== null && liste.length === 0} onPress={() => onChange([])}>Aucun</Puce>
        {[...DEGATS, ...liste.filter((d) => !DEGATS.includes(d))].map((d) => (
          <Puce key={d} actif={liste.includes(d)} onPress={() => basculer(d)}>{d}</Puce>
        ))}
      </Puces>
      <Champ placeholder="Autre dégât…" value={autre} onChangeText={setAutre} maxLength={60} returnKeyType="done" onSubmitEditing={ajouter} onBlur={ajouter} />
    </View>
  );
}

function Chrono({ rdv }: { rdv: Dossier }) {
  const [maintenant, setMaintenant] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setMaintenant(Date.now()), 15000);
    return () => clearInterval(t);
  }, []);
  const ecoule = rdv.lavageDemarreAt ? Math.max(0, Math.floor((maintenant - new Date(rdv.lavageDemarreAt).getTime()) / 60000)) : 0;
  return (
    <Carte style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
      <View style={{ flex: 1 }}>
        <T poids="gras" taille={17}>{rdv.prestation}</T>
        <T taille={14} couleur={c.gris}>{[rdv.client, rdv.vehicule].filter(Boolean).join(" · ")}</T>
      </View>
      <View style={{ alignItems: "flex-end" }}>
        <T poids="gras" taille={24} couleur={ecoule > rdv.dureeMinutes ? c.rouge : c.encre}>{duree(ecoule)}</T>
        <T taille={13} couleur={c.gris}>{`sur ${duree(rdv.dureeMinutes)} prévues`}</T>
      </View>
    </Carte>
  );
}

/** Un mot lu en direct dans l'application du client : objet retrouvé, fin proche. */
function MotAuClient({ rdv, enCours, envoyer }: { rdv: Dossier; enCours: boolean; envoyer: (texte: string, envoye: () => void) => Promise<void> }) {
  const [texte, setTexte] = useState("");
  return (
    <Carte style={{ gap: 10 }}>
      <T poids="gras" taille={16}>{`Un mot à ${rdv.contact.prenom}`}</T>
      {rdv.messages.map((m) => <T key={m.id} taille={14} couleur={c.gris}>{`Envoyé : ${m.texte}`}</T>)}
      <Champ placeholder="Ex. J'ai retrouvé une pièce sous le siège, je la pose dans la boîte à gants." value={texte} onChangeText={setTexte} maxLength={300} multiline />
      <Bouton
        genre="pale"
        enCours={enCours}
        inactif={!texte.trim()}
        // Le texte ne s'efface qu'une fois parti.
        onPress={() => void envoyer(texte.trim(), () => setTexte(""))}
      >
        Envoyer dans son application
      </Bouton>
    </Carte>
  );
}

/**
 * Le prix corrigé devant le client, dans les deux sens.
 *
 * En plus quand la prestation déborde — poils, sable, une heure de trop. En
 * moins quand une partie n'a pas été faite, ou qu'on fait un geste. Deux
 * boutons plutôt qu'un signe moins à saisir : sur un pavé numérique de
 * téléphone, le « − » se cherche, et un montant négatif tapé de travers se
 * lit mal.
 *
 * Chaque correction reste une ligne de facture à part : les fondre ferait
 * disparaître la raison, et c'est la raison qui justifie l'écart au client.
 */
function Supplement({ rdv, enCours, poser }: { rdv: Dossier; enCours: boolean; poser: (montant: number, motif: string) => Promise<void> }) {
  const [ouvert, setOuvert] = useState(false);
  const [sens, setSens] = useState<"plus" | "moins">("plus");
  const [motif, setMotif] = useState("");
  const [montant, setMontant] = useState("");
  const valeur = Number(montant.replace(",", "."));
  const valide = motif.trim().length >= 3 && Number.isFinite(valeur) && valeur > 0;
  const unite = rdv.pro ? "€ HT" : "€";
  const ecrit = `${sens === "moins" ? "−" : "+"}${valeur.toFixed(2).replace(".", ",")} ${unite}`;
  const fermer = () => {
    setOuvert(false);
    setSens("plus");
    setMotif("");
    setMontant("");
  };
  return (
    <>
      {rdv.ajustements.length > 0 && (
        <Carte style={{ gap: 8 }}>{rdv.ajustements.map((a, i) => <Info key={i} nom={a.motif} valeur={`${a.montant > 0 ? "+" : ""}${euros(a.montant)}`} />)}</Carte>
      )}
      {!ouvert ? <Bouton genre="pale" onPress={() => setOuvert(true)}>Corriger le prix</Bouton> : (
        <Carte style={{ gap: 14 }}>
          <Choix
            valeur={sens}
            onChange={setSens}
            options={[{ valeur: "plus", libelle: "Ajouter" }, { valeur: "moins", libelle: "Retirer" }]}
          />
          <Champ
            nom="Motif, imprimé sur la facture"
            placeholder={sens === "plus" ? "Ex. Poils d'animaux" : "Ex. Jantes non faites"}
            value={motif}
            onChangeText={setMotif}
            maxLength={80}
          />
          <Champ nom={`Montant (${unite})`} placeholder="20" keyboardType="decimal-pad" value={montant} onChangeText={setMontant} />
          <Bouton
            enCours={enCours}
            inactif={!valide}
            onPress={async () => {
              if (!(await confirmer(sens === "plus" ? "Ajouter ce supplément ?" : "Retirer ce montant ?", `${motif.trim()} : ${ecrit}. Le client doit être d'accord.`, sens === "plus" ? "Ajouter" : "Retirer"))) return;
              await poser(sens === "moins" ? -valeur : valeur, motif.trim());
              fermer();
            }}
          >
            {sens === "plus" ? "Ajouter" : "Retirer"}
          </Bouton>
          <Bouton genre="pale" onPress={fermer}>Annuler</Bouton>
        </Carte>
      )}
    </>
  );
}

function Termine({ rdv }: { rdv: Dossier }) {
  const { donnees } = useRequete<Tournee>("/api/operateur/tournee");
  const suivant = donnees?.rendezVous.find((r) => r.statut === "CONFIRME" && r.dateHeure > rdv.dateHeure);
  const paye = !!rdv.paiementConfirmeAt;
  return (
    <>
      <View style={{ alignItems: "center", gap: 6, paddingVertical: 20 }}>
        <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: c.vert, alignItems: "center", justifyContent: "center", marginBottom: 12 }}><Check color="#fff" size={36} strokeWidth={3} /></View>
        <T poids="gras" taille={28}>{paye ? "Paiement enregistré" : "Prestation terminée"}</T>
        {paye && <T poids="gras" taille={32}>{euros(rdv.prixTotal - rdv.acompteRegle)}</T>}
        <T couleur={c.gris}>{[rdv.client, paye && (rdv.modePaiement === "ESPECES" ? "espèces" : "carte")].filter(Boolean).join(" · ")}</T>
      </View>
      <Carte style={{ gap: 10 }}>
        <Info nom="Facture" valeur={rdv.numeroFacture ?? "Pas encore émise"} />
        <Info nom="Photos" valeur={`${rdv.photosAvant.length} avant · ${rdv.photosApres.length} après`} />
      </Carte>
      {suivant && (
        <Liste>
          {[<Ligne key="s" icone={Navigation} ton={suivant.pro ? "orange" : "gris"} titre={`${suivant.client} · ${suivant.ville}`} detail={`RDV suivant · ${jourLong(suivant.dateHeure)}, ${heure(suivant.dateHeure)}`} onPress={() => router.replace(`/operateur/rdv/${suivant.id}`)} />]}
        </Liste>
      )}
      <Bouton genre="pale" onPress={() => router.dismissTo("/operateur")}>Retour à ma tournée</Bouton>
    </>
  );
}
