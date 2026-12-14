import { NextResponse } from "next/server";
import { contextePro } from "@/lib/espacePro";
import { aLaPermissionPro } from "@/lib/permissions";
import { db } from "@/lib/db";
import { hashMotDePasse, verifierMotDePasse } from "@/lib/auth";
import { journaliser } from "@/lib/audit";

/**
 * Les réglages de l'espace.
 *
 * Trois choses distinctes, volontairement sur la même route parce qu'elles
 * tiennent dans un seul écran : la préférence de notification du compte,
 * son mot de passe, et l'adresse de facturation de la société — cette
 * dernière réservée au responsable, puisqu'elle décide où partent les
 * factures.
 */
export async function PATCH(request: Request) {
  const ctx = await contextePro();
  if (!ctx) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  if (ctx.lectureSeule) return NextResponse.json({ error: "Mode aperçu" }, { status: 403 });

  const corps = await request.json().catch(() => null);
  if (!corps) return NextResponse.json({ error: "Requête illisible" }, { status: 400 });

  if (typeof corps.notificationsEmail === "boolean") {
    await db.utilisateur.update({
      where: { id: ctx.utilisateurId },
      data: { notificationsEmail: corps.notificationsEmail },
    });
  }

  if (typeof corps.nom === "string") {
    await db.utilisateur.update({ where: { id: ctx.utilisateurId }, data: { nom: corps.nom.trim() || null } });
  }

  if (typeof corps.motDePasse === "string" && corps.motDePasse.length > 0) {
    if (corps.motDePasse.length < 10) {
      return NextResponse.json({ error: "Le mot de passe doit faire au moins 10 caractères." }, { status: 400 });
    }
    // L'ancien mot de passe est exigé : un poste laissé ouvert ne doit pas
    // suffire à verrouiller le compte de quelqu'un d'autre.
    const compte = await db.utilisateur.findUniqueOrThrow({ where: { id: ctx.utilisateurId } });
    const valide = await verifierMotDePasse(String(corps.ancienMotDePasse ?? ""), compte.passwordHash);
    if (!valide) return NextResponse.json({ error: "Mot de passe actuel incorrect." }, { status: 403 });

    await db.utilisateur.update({
      where: { id: ctx.utilisateurId },
      data: { passwordHash: await hashMotDePasse(corps.motDePasse) },
    });
    await journaliser({
      acteur: { sub: ctx.utilisateurId, email: ctx.email },
      action: "MOT_DE_PASSE_CHANGE",
      entite: "Utilisateur",
      entiteId: ctx.utilisateurId,
    });
  }

  if (typeof corps.emailFacturation === "string") {
    if (ctx.role !== "DIRECTION" && !aLaPermissionPro(ctx.role, "factures")) {
      return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
    }
    const adresse = corps.emailFacturation.trim().toLowerCase();
    if (adresse && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(adresse)) {
      return NextResponse.json({ error: "Adresse de facturation invalide." }, { status: 400 });
    }
    await db.entreprise.update({
      where: { id: ctx.entrepriseId },
      data: { emailFacturation: adresse || null },
    });
  }

  return NextResponse.json({ ok: true });
}
