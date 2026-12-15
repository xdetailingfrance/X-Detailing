import { contextePro, entrepriseDuContexte, sitesDeLEntreprise } from "@/lib/espacePro";
import { aLaPermissionPro, LIBELLE_ROLE } from "@/lib/permissions";
import { db } from "@/lib/db";
import { Carte, Rubrique, Titre } from "@/components/pro/ui";
import GestionSites from "@/components/pro/GestionSites";
import FormulaireParametres from "./FormulaireParametres";

/** Les réglages : sites, facturation, notifications, mot de passe. */
export default async function ParametresPro() {
  const ctx = await contextePro();
  if (!ctx) return null;

  const [entreprise, sites] = await Promise.all([entrepriseDuContexte(ctx), sitesDeLEntreprise(ctx)]);
  if (!entreprise) return null;

  const compte =
    ctx.role === "DIRECTION"
      ? null
      : await db.utilisateur.findUnique({
          where: { id: ctx.utilisateurId },
          select: { nom: true, email: true, notificationsEmail: true },
        });

  const gereFacturation = ctx.role !== "DIRECTION" && aLaPermissionPro(ctx.role, "factures");
  // En mode aperçu, la direction regarde sans toucher : les sites d'une
  // société se modifient depuis sa fiche, pas en se glissant chez elle.
  const gereSites = ctx.role !== "DIRECTION" && !ctx.lectureSeule && aLaPermissionPro(ctx.role, "sites");

  return (
    <div className="flex flex-col gap-6">
      <Titre titre="Paramètres" sousTitre={ctx.role === "DIRECTION" ? "Mode aperçu" : LIBELLE_ROLE[ctx.role]} />

      <Rubrique
        titre="Sites d'intervention"
        aide="Agences, concessions, ateliers — chacun se réserve indépendamment"
      >
        <Carte>
          <GestionSites sites={sites} base="/api/pro/sites" lectureSeule={!gereSites} />
          {!gereSites && (
            <p className="mt-3 text-xs text-[var(--muted)]">
              Seul le responsable du compte peut ajouter ou modifier un site.
            </p>
          )}
        </Carte>
      </Rubrique>

      <Rubrique titre="Société">
        <Carte className="flex flex-col gap-2 text-sm">
          <p className="font-medium">{entreprise.raisonSociale}</p>
          <p className="text-[var(--muted)]">
            SIRET {entreprise.siret}
            {entreprise.tvaIntra ? ` · TVA ${entreprise.tvaIntra}` : ""}
          </p>
          {entreprise.adresseSiege && (
            <p className="text-[var(--muted)]">
              {entreprise.adresseSiege}
              {entreprise.codePostalSiege ? `, ${entreprise.codePostalSiege}` : ""} {entreprise.villeSiege ?? ""}
            </p>
          )}
          <p className="text-xs text-[var(--muted)]">
            Une correction à apporter sur ces informations ? Écrivez-nous, elles figurent sur vos factures.
          </p>
        </Carte>
      </Rubrique>

      {!ctx.lectureSeule && compte && (
        <FormulaireParametres
          nom={compte.nom ?? ""}
          email={compte.email}
          notificationsEmail={compte.notificationsEmail}
          emailFacturation={gereFacturation ? (entreprise.emailFacturation ?? "") : null}
        />
      )}
    </div>
  );
}
