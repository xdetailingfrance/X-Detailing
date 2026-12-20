import { useLocalSearchParams } from "expo-router";
import Mail from "lucide-react-native/icons/mail";
import Phone from "lucide-react-native/icons/phone";
import { useState } from "react";
import { View } from "react-native";
import { appeler, avertir, confirmer, ecrireMail } from "@/lib/actions";
import { api } from "@/lib/api";
import { dateCourte, pluriel } from "@/lib/format";
import { nombre } from "@/lib/prix";
import { useRequete } from "@/lib/requete";
import { c } from "@/lib/theme";
import { ETAT_LICENCIE, type StatutLicencie } from "@/ui/licencie";
import { Barre, Bouton, Carte, Champ, Encart, Etat, Identite, Info, Page, Pastille, Puce, Puces, T, Titre } from "@/ui/base";

type Dossier = {
  id: string; prenom: string; nom: string; telephone: string; email: string; raisonSociale: string; siret: string; statutJuridique: "AUTO_ENTREPRENEUR" | "SOCIETE"; assujettiTva: boolean;
  ville: string; villeSouhaitee: string | null; message: string | null; statut: StatutLicencie; stripePret: boolean; acces: boolean; assuranceExpireLe: string | null; manque: string[];
  taux: number | null; secteurs: { id: string; nom: string }[]; secteursLibres: { id: string; nom: string }[]; note: number | null; nbNotes: number; aVenir: number;
};

export default function FicheLicencie() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { donnees: l, erreur, chargement, recharger } = useRequete<Dossier>(`/api/reseau/licencies/${id}`);
  const [choix, setChoix] = useState("");
  const [taux, setTaux] = useState("");
  const [enCours, setEnCours] = useState<string | null>(null);

  const agir = async (action: string, titre: string, message: string, valider: string, corps: object = {}) => {
    if (!(await confirmer(titre, message, valider, action === "suspendre" || action === "refuser"))) return;
    setEnCours(action);
    try {
      const r = await api<{ lien?: string; envoye?: boolean; aVenir?: number }>(`/api/reseau/licencies/${id}`, { corps: { action, ...corps } });
      if (r.lien) avertir("C'est fait", r.envoye ? "Le lien d'accès lui a été envoyé par e-mail." : "L'e-mail n'est pas parti. Renvoyez l'accès depuis le site pour copier le lien.");
      else if (r.aVenir) avertir("C'est fait", `${pluriel(r.aVenir, "lavage")} à venir : à confier à quelqu'un d'autre ou à annuler.`);
    } catch (e) {
      avertir("Rien n'a changé", e instanceof Error ? e.message : undefined);
    }
    await recharger();
    setEnCours(null);
  };
  const secteur = l?.secteursLibres.find((s) => s.id === choix) ?? l?.secteursLibres[0];
  const part = nombre(taux);

  return (
    <Page rafraichir={() => void recharger()} enCours={chargement} barre={<Barre titre="Licencié" />}>
      <Etat erreur={erreur} vide={!l} reessayer={() => void recharger()} />
      {l && (
        <>
          <Identite nom={`${l.prenom} ${l.nom}`} detail={l.raisonSociale} />
          <View style={{ flexDirection: "row" }}><Pastille ton={ETAT_LICENCIE[l.statut][1]}>{ETAT_LICENCIE[l.statut][0]}</Pastille></View>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Bouton genre="pale" icone={Phone} style={{ flex: 1 }} onPress={() => appeler(l.telephone)}>Appeler</Bouton>
            <Bouton genre="pale" icone={Mail} style={{ flex: 1 }} onPress={() => ecrireMail(l.email)}>Écrire</Bouton>
          </View>
          <Carte style={{ gap: 12 }}>
            <Info nom="Statut" valeur={l.statutJuridique === "SOCIETE" ? "Société" : "Auto-entrepreneur"} />
            <Info nom="SIRET" valeur={l.siret} />
            <Info nom="TVA" valeur={l.assujettiTva ? "Assujetti" : "Non assujetti"} />
            <Info nom="Ville" valeur={l.ville} />
            <Info nom="Secteur souhaité" valeur={l.villeSouhaitee ?? "—"} />
            <Info nom="Secteur confié" valeur={l.secteurs.map((s) => s.nom).join(", ") || "Aucun"} />
            <Info nom="Assurance RC pro" valeur={l.assuranceExpireLe ? `Jusqu'au ${dateCourte(l.assuranceExpireLe)}` : "Manquante"} />
            {l.taux !== null && <Info nom="Part X Detailing" valeur={`${String(l.taux).replace(".", ",")} %`} />}
            {l.statut !== "EN_ATTENTE" && <Info nom="Compte Stripe" valeur={l.stripePret ? "Prêt" : "À terminer"} />}
            {l.note !== null && <Info nom="Note des clients" valeur={`${String(l.note).replace(".", ",")} / 5 (${l.nbNotes})`} />}
          </Carte>
          {l.message && <Carte><T>{l.message}</T></Carte>}

          {(l.statut === "EN_ATTENTE" || l.statut === "REFUSE") && (
            <>
              <Titre>Valider le dossier</Titre>
              {l.manque.length > 0 ? <Encart ton="jaune"><T>{`Il manque : ${l.manque.join(", ")}. À déposer sur le site, au back-office.`}</T></Encart> : !secteur ? <Encart ton="jaune"><T>Aucun secteur libre. Créez-en un sur le site, au back-office.</T></Encart> : (
                <>
                  <T couleur={c.gris}>Secteur à lui confier</T>
                  <Puces>{l.secteursLibres.map((s) => <Puce key={s.id} actif={s.id === secteur.id} onPress={() => setChoix(s.id)}>{s.nom}</Puce>)}</Puces>
                  <Champ nom="Part X Detailing, en % du prix TTC" value={taux} onChangeText={setTaux} keyboardType="decimal-pad" />
                  <Bouton enCours={enCours === "valider"} inactif={part === null || part > 100} onPress={() => void agir("valider", `Valider ${l.prenom} ${l.nom} ?`, `Secteur ${secteur.nom}, part de ${taux} %. Il reçoit un e-mail pour créer son accès.`, "Valider", { secteurId: secteur.id, taux })}>Valider et envoyer l&apos;accès</Bouton>
                </>
              )}
            </>
          )}
          {l.statut === "EN_ATTENTE" && <Bouton genre="danger" enCours={enCours === "refuser"} onPress={() => void agir("refuser", "Refuser ce dossier ?", "Il ne reçoit aucun message automatique.", "Refuser")}>Refuser</Bouton>}
          {l.statut === "ACTIF" && !l.acces && <Bouton genre="pale" enCours={enCours === "acces"} onPress={() => void agir("acces", "Renvoyer l'accès ?", "L'ancien lien ne marchera plus.", "Renvoyer")}>Renvoyer l&apos;accès</Bouton>}
          {l.statut === "ACTIF" && <Bouton genre="danger" enCours={enCours === "suspendre"} onPress={() => void agir("suspendre", "Suspendre ce compte ?", `Son secteur se ferme aux réservations.${l.aVenir ? ` ${pluriel(l.aVenir, "lavage")} à venir resteront à traiter.` : ""}`, "Suspendre")}>Suspendre le compte</Bouton>}
          {l.statut === "SUSPENDU" && <Bouton enCours={enCours === "reactiver"} onPress={() => void agir("reactiver", "Réactiver ce compte ?", "Son secteur rouvre aux réservations.", "Réactiver")}>Réactiver le compte</Bouton>}
        </>
      )}
    </Page>
  );
}
