import { NextResponse } from "next/server";
import { contextePro, contratApplicable, entrepriseDuContexte, rendezVousDeLEntreprise } from "@/lib/espacePro";
import { creerReservationPro, creerReservationsPro } from "@/lib/reservationPro";
import { aLaPermissionPro } from "@/lib/permissions";
import { emailConfirmationRdvPro, emailNouveauRdvPro } from "@/lib/email";
import { notifierDirection } from "@/lib/notificationsPro";
import { journaliser } from "@/lib/audit";
import type { CategorieVehicule } from "@/lib/types";

export async function GET() {
  const ctx = await contextePro();
  if (!ctx) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  if (ctx.role !== "DIRECTION" && !aLaPermissionPro(ctx.role, "planning")) {
    return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
  }
  return NextResponse.json(await rendezVousDeLEntreprise(ctx));
}

/**
 * Poser un rendez-vous.
 *
 * Rien de ce que le navigateur envoie ne décide d'un prix : ni le montant,
 * ni la remise, ni la durée. Le corps ne dit que QUOI est demandé — le
 * créneau, le véhicule, la prestation — et le serveur calcule le reste
 * depuis le contrat.
 */
export async function POST(request: Request) {
  const ctx = await contextePro();
  if (!ctx) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  if (ctx.role !== "DIRECTION" && !aLaPermissionPro(ctx.role, "reserver")) {
    return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
  }

  const corps = await request.json().catch(() => null);
  if (!corps) return NextResponse.json({ error: "Requête illisible" }, { status: 400 });

  const entreprise = await entrepriseDuContexte(ctx);
  const contrat = entreprise ? await contratApplicable(entreprise.id) : null;
  if (!entreprise) return NextResponse.json({ error: "Espace inconnu" }, { status: 404 });
  if (!contrat) return NextResponse.json({ error: "Aucun contrat ne permet de réserver." }, { status: 403 });

  const base = {
    jour: String(corps.jour ?? ""),
    heure: String(corps.heure ?? ""),
    packId: String(corps.packId ?? ""),
    categorie: (corps.categorie ?? "BERLINE") as CategorieVehicule,
    siteId: String(corps.siteId ?? ""),
    pretPour: corps.pretPour ?? null,
    contactSurPlace: corps.contactSurPlace ?? null,
    emplacementCles: corps.emplacementCles ?? null,
    commentaire: corps.commentaire ?? null,
  };

  // Plusieurs véhicules : ils s'enchaînent sur les créneaux libres suivants.
  const flotte: { plaque: string; modele?: string | null }[] = Array.isArray(corps.vehicules)
    ? corps.vehicules.map((v: { plaque?: unknown; modele?: unknown }) => ({
        plaque: String(v?.plaque ?? ""),
        modele: v?.modele ? String(v.modele) : null,
      }))
    : [{ plaque: String(corps.plaque ?? ""), modele: corps.modele ? String(corps.modele) : null }];

  if (flotte.length === 1) {
    const resultat = await creerReservationPro(ctx, entreprise, contrat, {
      ...base,
      plaque: flotte[0].plaque,
      modele: flotte[0].modele,
      couleur: corps.couleur ?? null,
    });
    if (!resultat.ok) return NextResponse.json({ error: resultat.erreur }, { status: 409 });

    await journaliser({
      acteur: { sub: ctx.utilisateurId, email: ctx.email },
      action: "RESERVATION_PRO",
      entite: "RendezVous",
      entiteId: resultat.valeur.id,
      details: `${entreprise.raisonSociale} — ${flotte[0].plaque}`,
    });
    await notifierDirection(entreprise, resultat.valeur);
    await emailNouveauRdvPro(resultat.valeur);
    await emailConfirmationRdvPro(resultat.valeur, ctx.email);
    return NextResponse.json({ rendezVous: resultat.valeur }, { status: 201 });
  }

  const { poses, refus } = await creerReservationsPro(ctx, entreprise, contrat, base, flotte);
  for (const rdv of poses) {
    await notifierDirection(entreprise, rdv);
    await emailNouveauRdvPro(rdv);
  }
  if (poses.length > 0) {
    await journaliser({
      acteur: { sub: ctx.utilisateurId, email: ctx.email },
      action: "RESERVATION_PRO_MULTIPLE",
      entite: "Entreprise",
      entiteId: entreprise.id,
      details: `${poses.length} véhicule(s) posé(s), ${refus.length} refusé(s)`,
    });
  }
  if (poses.length === 0) {
    return NextResponse.json({ error: refus[0]?.erreur ?? "Aucun créneau libre.", refus }, { status: 409 });
  }
  return NextResponse.json({ rendezVous: poses, refus }, { status: 201 });
}
