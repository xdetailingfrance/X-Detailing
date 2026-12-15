import { NextResponse } from "next/server";
import { tamponParDefaut } from "@/lib/reglages";
import { getSession } from "@/lib/session";
import { aLaPermission } from "@/lib/permissions";
import { creerVersionContrat, type DonneesContrat } from "@/lib/entreprises";
import { notifierEntreprise } from "@/lib/notificationsPro";
import { journaliser } from "@/lib/audit";
import { DUREES_ENGAGEMENT, POURCENTAGES_ANNULATION } from "@/lib/pro";

/**
 * Une nouvelle version de contrat.
 *
 * Les valeurs par défaut sont celles décidées avec la direction ; elles
 * sont explicites ici plutôt que dispersées dans un formulaire, pour qu'un
 * changement de politique se fasse en un endroit.
 */
export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  if (!aLaPermission(session.role, "pro")) return NextResponse.json({ error: "Accès refusé" }, { status: 403 });

  const corps = await request.json().catch(() => null);
  const entrepriseId = String(corps?.entrepriseId ?? "");
  if (!entrepriseId) return NextResponse.json({ error: "Société requise" }, { status: 400 });

  const dureeMois =
    corps.dureeMois == null || corps.dureeMois === "" ? null : Number(corps.dureeMois);
  if (dureeMois != null && !DUREES_ENGAGEMENT.includes(dureeMois as (typeof DUREES_ENGAGEMENT)[number]) && dureeMois <= 0) {
    return NextResponse.json({ error: "Durée d'engagement invalide" }, { status: 400 });
  }
  const annulationPourcent = Number(corps.annulationPourcent ?? 0);
  if (!POURCENTAGES_ANNULATION.includes(annulationPourcent as (typeof POURCENTAGES_ANNULATION)[number])) {
    return NextResponse.json({ error: "Pénalité d'annulation invalide" }, { status: 400 });
  }

  const donnees: DonneesContrat = {
    dateDebut: String(corps.dateDebut ?? ""),
    dureeMois,
    tacitReconduction: Boolean(corps.tacitReconduction),
    preavisJours: Number(corps.preavisJours ?? 30),
    exclusivite: Boolean(corps.exclusivite),
    perimetreExclusivite: corps.perimetreExclusivite ?? null,
    clauseExclusivite: corps.clauseExclusivite ?? null,
    remiseDureePourcent: Number(corps.remiseDureePourcent ?? 0),
    finTest: corps.finTest ?? null,
    modeValidation: corps.modeValidation === "MANUELLE" ? "MANUELLE" : "AUTOMATIQUE",
    delaiMinHeures: Number(corps.delaiMinHeures ?? 24),
    horizonJours: Number(corps.horizonJours ?? 21),
    annulationGratuiteHeures: Number(corps.annulationGratuiteHeures ?? 12),
    annulationPourcent,
    releveMensuel: corps.releveMensuel !== false,
    echeanceJours: Number(corps.echeanceJours ?? 30),
    tauxTva: Number(corps.tauxTva ?? 0.2),
    volumeMensuel: corps.volumeMensuel ? Number(corps.volumeMensuel) : null,
    tamponTrajetMinutes: Number(corps.tamponTrajetMinutes ?? (await tamponParDefaut())),
    confidentialiteMois: Number(corps.confidentialiteMois ?? 24),
    nonSollicitationMois: Number(corps.nonSollicitationMois ?? 12),
    penaliteForfaitaire:
      corps.penaliteForfaitaire == null || corps.penaliteForfaitaire === ""
        ? null
        : Number(corps.penaliteForfaitaire),
    statut: corps.statut ?? "BROUILLON",
  };

  const resultat = await creerVersionContrat(entrepriseId, donnees, session.email);
  if (!resultat.ok) return NextResponse.json({ error: resultat.erreur }, { status: 400 });

  if (donnees.statut === "ACTIF" || donnees.statut === "EN_TEST") {
    await notifierEntreprise(entrepriseId, "contrat", {
      type: "CONTRAT",
      titre: donnees.statut === "EN_TEST" ? "Votre période de test est ouverte" : "Votre contrat est actif",
      corps: "Vous pouvez réserver dès maintenant.",
      lien: "/espace-pro/contrat",
    });
  }

  await journaliser({
    acteur: session,
    action: "CONTRAT_PRO_CREE",
    entite: "Contrat",
    entiteId: resultat.valeur.id,
    details: `Version ${resultat.valeur.version} — ${donnees.statut}`,
  });
  return NextResponse.json(resultat.valeur, { status: 201 });
}
