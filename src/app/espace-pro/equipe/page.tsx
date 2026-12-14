import { redirect } from "next/navigation";
import { contextePro, equipeDeLEntreprise, invitationsEnCours } from "@/lib/espacePro";
import { aLaPermissionPro, LIBELLE_ROLE } from "@/lib/permissions";
import { formatParis } from "@/lib/heure";
import { Carte, Pastille, Rubrique, Titre, Vide } from "@/components/pro/ui";
import GestionEquipe from "./GestionEquipe";

/**
 * Les accès de la société.
 *
 * Le responsable invite ses collègues et son comptable. Chaque invitation
 * est nominative, à usage unique, et vaut sept jours.
 */
export default async function EquipePro() {
  const ctx = await contextePro();
  if (!ctx) return null;
  if (ctx.role !== "DIRECTION" && !aLaPermissionPro(ctx.role, "equipe")) redirect("/espace-pro");

  const [equipe, invitations] = await Promise.all([equipeDeLEntreprise(ctx), invitationsEnCours(ctx)]);

  return (
    <div className="flex flex-col gap-6">
      <Titre titre="Équipe" sousTitre="Qui accède à cet espace, et avec quels droits." />

      <Rubrique titre="Accès actifs">
        <div className="flex flex-col gap-2">
          {equipe.map((membre) => (
            <Carte key={membre.id} className="flex flex-wrap items-center justify-between gap-3">
              <span className="flex min-w-0 flex-col">
                <span className="font-medium">{membre.nom ?? membre.email}</span>
                {membre.nom && <span className="truncate text-xs text-[var(--muted)]">{membre.email}</span>}
              </span>
              <span className="flex items-center gap-3">
                <Pastille libelle={LIBELLE_ROLE[membre.role]} ton={membre.role === "PRO_COMPTABLE" ? "neutre" : "accent"} />
                {!ctx.lectureSeule && membre.id !== ctx.utilisateurId && (
                  <GestionEquipe mode="retirer" id={membre.id} libelle={membre.nom ?? membre.email} />
                )}
              </span>
            </Carte>
          ))}
        </div>
      </Rubrique>

      {invitations.length > 0 && (
        <Rubrique titre="Invitations en cours">
          <div className="flex flex-col gap-2">
            {invitations.map((invitation) => (
              <Carte key={invitation.id} className="flex flex-wrap items-center justify-between gap-3 text-sm">
                <span>
                  <span className="block font-medium">{invitation.email}</span>
                  <span className="text-xs text-[var(--muted)]">
                    Expire le {formatParis(invitation.expireLe, { dateStyle: "long" })}
                  </span>
                </span>
                <Pastille libelle={LIBELLE_ROLE[invitation.role]} />
              </Carte>
            ))}
          </div>
        </Rubrique>
      )}

      {ctx.lectureSeule ? (
        <Vide>Mode aperçu : les invitations ne sont pas modifiables ici.</Vide>
      ) : (
        <Rubrique titre="Inviter quelqu'un">
          <GestionEquipe mode="inviter" />
        </Rubrique>
      )}
    </div>
  );
}
