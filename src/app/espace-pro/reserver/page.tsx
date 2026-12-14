import { redirect } from "next/navigation";
import {
  contextePro,
  contratApplicable,
  entrepriseDuContexte,
  sitesDeLEntreprise,
  vehiculesDeLEntreprise,
} from "@/lib/espacePro";
import { aLaPermissionPro } from "@/lib/permissions";
import { MOTIF_REFUS, refusDeReservation } from "@/lib/pro";
import { jourParis } from "@/lib/heure";
import { Carte, Titre, Vide } from "@/components/pro/ui";
import FormulaireReservation from "./FormulaireReservation";

/** Dans N heures — isolé pour que le rendu de la page reste pur. */
function dans(heures: number) {
  return new Date(Date.now() + heures * 3600000);
}

/**
 * La page de réservation.
 *
 * Tout ce dont le formulaire a besoin est préparé ici, côté serveur : la
 * grille du contrat, les sites de la société, sa flotte. Le navigateur ne
 * demande ensuite qu'une chose — les créneaux libres.
 */
export default async function ReserverPro() {
  const ctx = await contextePro();
  if (!ctx) return null;
  if (ctx.role !== "DIRECTION" && !aLaPermissionPro(ctx.role, "reserver")) redirect("/espace-pro");

  const [entreprise, contrat] = await Promise.all([entrepriseDuContexte(ctx), contratApplicable(ctx.entrepriseId)]);
  if (!entreprise) return null;

  // Le même refus que celui que le serveur opposera à l'enregistrement :
  // mieux vaut l'expliquer maintenant que laisser remplir un formulaire.
  const refus = refusDeReservation(entreprise, contrat, dans(48));
  if (refus === "ESPACE_INACTIF" || refus === "CONTRAT_ABSENT" || refus === "CONTRAT_FERME" || !contrat) {
    return (
      <div className="flex flex-col gap-6">
        <Titre titre="Réserver un lavage" />
        <Vide>{MOTIF_REFUS[refus ?? "CONTRAT_ABSENT"]} Contactez-nous et nous ouvrons l&apos;accès.</Vide>
      </div>
    );
  }

  const [sites, vehicules] = await Promise.all([sitesDeLEntreprise(ctx), vehiculesDeLEntreprise(ctx)]);
  if (sites.length === 0) {
    return (
      <div className="flex flex-col gap-6">
        <Titre titre="Réserver un lavage" />
        <Vide>
          Aucun site d&apos;intervention n&apos;est enregistré pour votre société. Ajoutez-en un dans Paramètres, ou
          dites-le-nous.
        </Vide>
      </div>
    );
  }

  const tarifs = contrat.tarifs
    .filter((t) => t.actif)
    .map((t) => ({
      packId: t.packId,
      packNom: t.pack.nom,
      categorie: t.categorie,
      prixHt: t.prixHt,
      dureeMinutes: t.dureeMinutes,
    }));

  if (tarifs.length === 0) {
    return (
      <div className="flex flex-col gap-6">
        <Titre titre="Réserver un lavage" />
        <Vide>Votre contrat ne comporte encore aucune prestation. Nous la posons et vous prévenons.</Vide>
      </div>
    );
  }

  // Le premier jour proposé respecte le délai minimum du contrat.
  const premierJour = jourParis(dans(contrat.delaiMinHeures));

  return (
    <div className="flex flex-col gap-8">
      <Titre
        titre="Réserver un lavage"
        sousTitre={`Aux conditions de votre contrat — prix figé à la réservation, règlement à ${contrat.echeanceJours} jours.`}
      />
      {contrat.modeValidation === "MANUELLE" && (
        <Carte className="text-sm text-[var(--muted)]">
          Votre contrat prévoit une validation : le rendez-vous est enregistré en attente, et nous vous confirmons le
          créneau.
        </Carte>
      )}
      <FormulaireReservation
        tarifs={tarifs}
        sites={sites}
        vehicules={vehicules.map((v) => ({
          immatriculation: v.immatriculation ?? "",
          modele: v.modele,
          categorie: v.categorie,
        }))}
        tauxTva={contrat.tauxTva}
        remiseDureePourcent={contrat.remiseDureePourcent}
        premierJour={premierJour}
      />
    </div>
  );
}
