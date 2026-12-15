import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { aLaPermission } from "@/lib/permissions";
import { archiverEntreprise, creerInvitation, entrepriseComplete, supprimerEntreprise } from "@/lib/entreprises";
import { db } from "@/lib/db";
import { emailEspaceProActive, emailInvitationPro } from "@/lib/email";
import { journaliser } from "@/lib/audit";
import type { StatutEntreprise } from "@/lib/pro";

const STATUTS: StatutEntreprise[] = ["EN_ATTENTE", "ACTIVE", "SUSPENDUE"];

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  if (!aLaPermission(session.role, "pro")) return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
  const { id } = await params;
  const entreprise = await entrepriseComplete(id);
  if (!entreprise) return NextResponse.json({ error: "Introuvable" }, { status: 404 });
  return NextResponse.json(entreprise);
}

/**
 * Modifier la fiche société, ou l'activer.
 *
 * L'activation prévient la société : sans message, elle attendrait sans
 * savoir que son espace est ouvert.
 */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  if (!aLaPermission(session.role, "pro")) return NextResponse.json({ error: "Accès refusé" }, { status: 403 });

  const { id } = await params;
  const corps = await request.json().catch(() => null);
  if (!corps) return NextResponse.json({ error: "Requête illisible" }, { status: 400 });

  const avant = await db.entreprise.findUnique({ where: { id } });
  if (!avant) return NextResponse.json({ error: "Introuvable" }, { status: 404 });

  const statut = STATUTS.includes(corps.statut) ? (corps.statut as StatutEntreprise) : avant.statut;
  const apres = await db.entreprise.update({
    where: { id },
    data: {
      statut,
      raisonSociale: corps.raisonSociale?.trim() || avant.raisonSociale,
      logoUrl: corps.logoUrl !== undefined ? corps.logoUrl?.trim() || null : avant.logoUrl,
      emailFacturation:
        corps.emailFacturation !== undefined ? corps.emailFacturation?.trim() || null : avant.emailFacturation,
      telephone: corps.telephone !== undefined ? corps.telephone?.trim() || null : avant.telephone,
      tvaIntra: corps.tvaIntra !== undefined ? corps.tvaIntra?.trim() || null : avant.tvaIntra,
      adresseSiege: corps.adresseSiege !== undefined ? corps.adresseSiege?.trim() || null : avant.adresseSiege,
      codePostalSiege:
        corps.codePostalSiege !== undefined ? corps.codePostalSiege?.trim() || null : avant.codePostalSiege,
      villeSiege: corps.villeSiege !== undefined ? corps.villeSiege?.trim() || null : avant.villeSiege,
    },
  });

  if (avant.statut !== "ACTIVE" && apres.statut === "ACTIVE") {
    const destinataire = apres.emailFacturation;
    if (destinataire) {
      // Une société qui vient de demander son espace n'a encore aucun
      // compte : lui annoncer que l'espace est ouvert sans lui donner de
      // quoi s'y connecter, c'est lui montrer une porte fermée. On lui
      // envoie donc l'invitation, qui est le seul chemin vers un mot de
      // passe — celui-ci se choisit, il ne s'expédie jamais par e-mail.
      const comptes = await db.utilisateur.count({ where: { entrepriseId: apres.id, actif: true } });
      // Une société qui revient a gardé ses comptes, que le retrait avait
      // seulement endormis. Les réveiller rend aux mêmes personnes leurs
      // identifiants d'avant ; les réinviter buterait sur leur propre
      // adresse, déjà prise par le compte dormant.
      const reveilles =
        comptes === 0
          ? await db.utilisateur.updateMany({
              where: { entrepriseId: apres.id, actif: false },
              data: { actif: true },
            })
          : { count: 0 };
      if (comptes === 0 && reveilles.count === 0) {
        const invitation = await creerInvitation(apres.id, destinataire, "PRO_RESPONSABLE", session.email);
        if (invitation.ok) {
          await emailInvitationPro({
            destinataire,
            raisonSociale: apres.raisonSociale,
            role: "responsable",
            jeton: invitation.valeur.jeton,
            expireLe: invitation.valeur.expireLe,
            entrepriseId: apres.id,
          });
        } else {
          // L'invitation a échoué (adresse déjà prise, par exemple) : la
          // société est activée quand même, et reçoit l'annonce simple.
          await emailEspaceProActive({
            destinataire,
            raisonSociale: apres.raisonSociale,
            entrepriseId: apres.id,
          });
        }
      } else {
        await emailEspaceProActive({
          destinataire,
          raisonSociale: apres.raisonSociale,
          entrepriseId: apres.id,
        });
      }
    }
  }

  await journaliser({
    acteur: session,
    action: "ESPACE_PRO_MODIFIE",
    entite: "Entreprise",
    entiteId: id,
    details: avant.statut !== apres.statut ? `Statut ${avant.statut} → ${apres.statut}` : "Fiche mise à jour",
  });
  return NextResponse.json({ ok: true });
}

/**
 * Retirer une société de l'Espace Pro, ou l'effacer.
 *
 * Le retrait n'est pas une suppression de données : les rendez-vous, les
 * factures et les règlements restent, parce qu'une pièce comptable se
 * conserve. Ce qui disparaît, ce sont les accès.
 *
 * L'effacement (« ?definitif=1 ») ne laisse rien, et n'est donc accepté
 * que pour une société qui n'a rien laissé : aucun rendez-vous, aucune
 * facture. Son SIRET redevient libre, et elle pourra redemander un espace
 * comme si elle n'était jamais venue.
 */
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  if (!aLaPermission(session.role, "pro")) return NextResponse.json({ error: "Accès refusé" }, { status: 403 });

  const { id } = await params;

  if (new URL(request.url).searchParams.get("definitif") === "1") {
    const efface = await supprimerEntreprise(id);
    if (!efface.ok) return NextResponse.json({ error: efface.erreur }, { status: 400 });
    await journaliser({
      acteur: session,
      action: "ESPACE_PRO_SUPPRIME",
      entite: "Entreprise",
      entiteId: id,
      details: `${efface.valeur.raisonSociale} (SIRET ${efface.valeur.siret}) effacée`,
    });
    return NextResponse.json({ efface: true, ...efface.valeur });
  }

  const resultat = await archiverEntreprise(id, session.email);
  if (!resultat.ok) return NextResponse.json({ error: resultat.erreur }, { status: 400 });

  await journaliser({
    acteur: session,
    action: "ESPACE_PRO_RETIRE",
    entite: "Entreprise",
    entiteId: id,
    details: `${resultat.valeur.comptesRevoques} compte(s) révoqué(s), ${resultat.valeur.facturesConservees} facture(s) conservée(s)`,
  });
  return NextResponse.json(resultat.valeur);
}
