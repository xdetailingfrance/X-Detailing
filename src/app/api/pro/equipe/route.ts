import { NextResponse } from "next/server";
import { contextePro, equipeDeLEntreprise, invitationsEnCours, entrepriseDuContexte } from "@/lib/espacePro";
import { creerInvitation } from "@/lib/entreprises";
import { aLaPermissionPro } from "@/lib/permissions";
import { ROLES_PRO } from "@/lib/pro";
import { emailInvitationPro } from "@/lib/email";
import { journaliser } from "@/lib/audit";
import type { RoleUtilisateur } from "@/lib/types";

export async function GET() {
  const ctx = await contextePro();
  if (!ctx) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  if (ctx.role !== "DIRECTION" && !aLaPermissionPro(ctx.role, "equipe")) {
    return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
  }
  return NextResponse.json({
    equipe: await equipeDeLEntreprise(ctx),
    invitations: await invitationsEnCours(ctx),
  });
}

/**
 * Inviter un collègue ou le comptable.
 *
 * Le responsable choisit un rôle professionnel et rien d'autre : la liste
 * est vérifiée ici, sans quoi un corps de requête bricolé créerait un
 * compte interne.
 */
export async function POST(request: Request) {
  const ctx = await contextePro();
  if (!ctx) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  if (ctx.lectureSeule) return NextResponse.json({ error: "Mode aperçu" }, { status: 403 });
  if (ctx.role !== "DIRECTION" && !aLaPermissionPro(ctx.role, "equipe")) {
    return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
  }

  const corps = (await request.json().catch(() => null)) as { email?: string; role?: string } | null;
  const role = String(corps?.role ?? "") as RoleUtilisateur;
  if (!ROLES_PRO.includes(role as (typeof ROLES_PRO)[number])) {
    return NextResponse.json({ error: "Rôle inconnu." }, { status: 400 });
  }

  const entreprise = await entrepriseDuContexte(ctx);
  if (!entreprise) return NextResponse.json({ error: "Espace inconnu" }, { status: 404 });

  const invitation = await creerInvitation(entreprise.id, String(corps?.email ?? ""), role, ctx.email);
  if (!invitation.ok) return NextResponse.json({ error: invitation.erreur }, { status: 400 });

  const envoi = await emailInvitationPro({
    destinataire: String(corps?.email).trim().toLowerCase(),
    raisonSociale: entreprise.raisonSociale,
    role,
    jeton: invitation.valeur.jeton,
    expireLe: invitation.valeur.expireLe,
    entrepriseId: entreprise.id,
  });
  await journaliser({
    acteur: { sub: ctx.utilisateurId, email: ctx.email },
    action: "INVITATION_PRO",
    entite: "Entreprise",
    entiteId: entreprise.id,
    details: `${corps?.email} — ${role}`,
  });
  return NextResponse.json({ ok: true, envoye: envoi.envoye, expireLe: invitation.valeur.expireLe }, { status: 201 });
}
