import { contextePro, entrepriseDuContexte, sitesDeLEntreprise } from "@/lib/espacePro";
import { aLaPermissionPro, LIBELLE_ROLE } from "@/lib/permissions";
import { db } from "@/lib/db";
import { Carte, Rubrique, Titre, Vide } from "@/components/pro/ui";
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

  return (
    <div className="flex flex-col gap-6">
      <Titre titre="Paramètres" sousTitre={ctx.role === "DIRECTION" ? "Mode aperçu" : LIBELLE_ROLE[ctx.role]} />

      <Rubrique titre="Sites d'intervention" aide="Pour en ajouter un, dites-le-nous : nous vérifions la zone">
        {sites.length === 0 ? (
          <Vide>Aucun site enregistré.</Vide>
        ) : (
          <div className="flex flex-col gap-2">
            {sites.map((site) => (
              <Carte key={site.id} className="text-sm">
                <p className="font-medium">{site.libelle ?? site.ville}</p>
                <p className="text-[var(--muted)]">
                  {site.adresse}
                  {site.codePostal ? `, ${site.codePostal}` : ""} {site.ville}
                </p>
                {site.contactSurPlace && (
                  <p className="mt-1 text-xs text-[var(--muted)]">Contact sur place : {site.contactSurPlace}</p>
                )}
              </Carte>
            ))}
          </div>
        )}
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
