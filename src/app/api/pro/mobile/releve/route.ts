import { NextResponse } from "next/server";
import { contextePro, contratApplicable, entrepriseDuContexte, prochainsRendezVous } from "@/lib/espacePro";
import { moisParis } from "@/lib/heure";
import { aLaPermissionPro } from "@/lib/permissions";
import { releveDuMois } from "@/lib/relevePro";

// Le relevé du mois en cours, et le prochain passage si le compte a le
// droit de voir le planning (le comptable de la société ne l'a pas).
export async function GET() {
  const ctx = await contextePro();
  if (!ctx) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  if (ctx.role !== "DIRECTION" && !aLaPermissionPro(ctx.role, "factures")) {
    return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
  }
  const entreprise = await entrepriseDuContexte(ctx);
  if (!entreprise) return NextResponse.json({ error: "Espace fermé" }, { status: 403 });
  const planning = ctx.role === "DIRECTION" || aLaPermissionPro(ctx.role, "planning");

  const contrat = await contratApplicable(ctx.entrepriseId);
  const [releve, prochains] = await Promise.all([
    releveDuMois(ctx.entrepriseId, moisParis(), contrat?.tauxTva ?? 0.2),
    planning ? prochainsRendezVous(ctx, 1) : [],
  ]);
  return NextResponse.json({
    raisonSociale: entreprise.raisonSociale,
    releve,
    echeanceJours: contrat?.echeanceJours ?? null,
    prochain: prochains[0] ? { id: prochains[0].id, dateHeure: prochains[0].dateHeure, ville: prochains[0].adresse.ville } : null,
  });
}
