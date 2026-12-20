import CreditCard from "lucide-react-native/icons/credit-card";
import FileText from "lucide-react-native/icons/file-text";
import { useState } from "react";
import { avertir } from "@/lib/actions";
import { api } from "@/lib/api";
import { dateCourte, euros, majuscule, moisAnnee, pluriel } from "@/lib/format";
import { ouvrirPaiement } from "@/lib/paiement";
import { ouvrirPdf } from "@/lib/pdf";
import { useRequete } from "@/lib/requete";
import { c } from "@/lib/theme";
import { Barre, Bouton, Carte, Etat, Identite, Info, Ligne, Liste, Page, Pastille, T, Titre, Vide } from "@/ui/base";

type Licence = {
  raisonSociale: string; siret: string; statut: "ACTIF" | "SUSPENDU" | "EN_ATTENTE" | "REFUSE"; assuranceExpireLe: string | null; taux: number;
  stripe: "PRET" | "INDISPONIBLE" | "A_TERMINER" | "A_FAIRE";
  secteurs: { id: string; nom: string; communes: number; enService: boolean }[];
  mois: { libelle: string; lavages: number; ca: number; part: number; pourMoi: number; note: number | null };
  factures: { id: string; numero: string; mois: string; totalTtc: number; reste: number }[];
};
const STRIPE = {
  PRET: "Compte prêt. Les paiements de vos clients arrivent chez vous.",
  A_FAIRE: "À faire une fois : c'est ce qui vous permet d'être payé, et d'ouvrir votre secteur.",
  A_TERMINER: "Stripe attend encore des informations de votre part.",
  INDISPONIBLE: "X Detailing vous préviendra dès que l'inscription sera ouverte.",
} as const;

export default function MaLicence() {
  const { donnees, erreur, chargement, recharger } = useRequete<{ licence: Licence | null }>("/api/operateur/licence");
  const [enCours, setEnCours] = useState(false);
  const l = donnees?.licence;
  const connecter = async () => {
    setEnCours(true);
    try {
      const { url } = await api<{ url: string }>("/api/operateur/licence", { methode: "POST" });
      await ouvrirPaiement(url);
      await recharger();
    } catch (e) {
      avertir("Stripe", e instanceof Error ? e.message : undefined);
    }
    setEnCours(false);
  };
  const voir = async (f: Licence["factures"][number]) => {
    try {
      await ouvrirPdf(`/api/operateur/licence/factures/${f.id}`, f.numero);
    } catch (e) {
      avertir("Facture", e instanceof Error ? e.message : undefined);
    }
  };
  return (
    <Page rafraichir={() => void recharger()} enCours={chargement} barre={<Barre titre="Ma licence" />}>
      <Etat erreur={erreur} vide={!donnees} reessayer={() => void recharger()} />
      {donnees && !l && <Vide>Cet écran est réservé aux licenciés du réseau.</Vide>}
      {l && (
        <>
          <Identite nom={l.raisonSociale} detail={l.statut === "SUSPENDU" ? "Compte suspendu" : `SIRET ${l.siret}`} />
          <Carte style={{ gap: 12 }}>
            <T poids="gras" taille={18}>Mes paiements</T>
            <T couleur={c.gris}>{STRIPE[l.stripe]}</T>
            {(l.stripe === "A_FAIRE" || l.stripe === "A_TERMINER") && (
              <Bouton icone={CreditCard} enCours={enCours} onPress={() => void connecter()}>{l.stripe === "A_FAIRE" ? "Connecter mon compte Stripe" : "Reprendre avec Stripe"}</Bouton>
            )}
          </Carte>
          <Carte style={{ gap: 12 }}>
            <T poids="gras" taille={18}>Mon secteur</T>
            {l.secteurs.length === 0 && <T couleur={c.gris}>Aucun secteur pour le moment.</T>}
            {l.secteurs.map((s) => (
              <Info key={s.id} nom={`${s.nom} (${pluriel(s.communes, "commune")})`} valeur={s.enService ? "En service" : "Pas encore ouvert"} />
            ))}
            {l.assuranceExpireLe && <Info nom="Assurance valable jusqu'au" valeur={dateCourte(l.assuranceExpireLe)} />}
          </Carte>
          <Carte style={{ gap: 12 }}>
            <T poids="gras" taille={18}>{majuscule(l.mois.libelle)}</T>
            <Info nom="Lavages terminés" valeur={String(l.mois.lavages)} />
            <Info nom="Payé par les clients" valeur={euros(l.mois.ca)} />
            <Info nom={`Part X Detailing (${String(l.taux).replace(".", ",")} %)`} valeur={euros(l.mois.part)} />
            <Info nom="Pour vous" valeur={euros(l.mois.pourMoi)} />
            <T taille={14} couleur={c.gris}>Avant les frais de Stripe sur les paiements par carte.</T>
            {l.mois.note !== null && <Info nom="Note des clients" valeur={`${String(l.mois.note).replace(".", ",")} / 5`} />}
          </Carte>
          <Titre>Factures de X Detailing</Titre>
          {l.factures.length === 0 ? <T couleur={c.gris}>La première arrive au début du mois qui suit votre premier lavage.</T> : (
            <Liste>
              {l.factures.map((f) => (
                <Ligne key={f.id} icone={FileText} titre={moisAnnee(`${f.mois}-15`)} detail={`${f.numero} · ${euros(f.totalTtc)}`} onPress={() => void voir(f)}
                  droite={f.reste > 0 ? <Pastille ton="jaune">{`${euros(f.reste)} à régler`}</Pastille> : undefined} />
              ))}
            </Liste>
          )}
        </>
      )}
    </Page>
  );
}
