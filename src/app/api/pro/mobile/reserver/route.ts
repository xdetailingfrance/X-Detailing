import { NextResponse } from "next/server";
import { CATEGORIES_VEHICULE } from "@/lib/clients";
import { contextePro, contratApplicable, entrepriseDuContexte, sitesDeLEntreprise, vehiculesDeLEntreprise } from "@/lib/espacePro";
import { aLaPermissionPro } from "@/lib/permissions";
import { catalogueDuContrat } from "@/lib/reservationPro";

// De quoi remplir le formulaire de réservation : prestations et prix du
// contrat, sites et véhicules de la société.
export async function GET() {
  const ctx = await contextePro();
  if (!ctx) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  if (ctx.role !== "DIRECTION" && !aLaPermissionPro(ctx.role, "reserver")) {
    return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
  }
  const entreprise = await entrepriseDuContexte(ctx);
  if (!entreprise) return NextResponse.json({ error: "Espace fermé" }, { status: 403 });
  const contrat = await contratApplicable(ctx.entrepriseId);
  const [sites, vehicules] = await Promise.all([sitesDeLEntreprise(ctx), vehiculesDeLEntreprise(ctx)]);
  return NextResponse.json({
    ouvert: entreprise.statut === "ACTIVE" && Boolean(contrat),
    horizonJours: contrat?.horizonJours ?? 0,
    catalogue: contrat
      ? Object.fromEntries(
          CATEGORIES_VEHICULE.map((c) => [
            c,
            catalogueDuContrat(contrat, c).map((p) => ({
              packId: p.packId,
              nom: p.packNom,
              dureeMinutes: p.dureeMinutes,
              ht: p.ventilation.ht,
            })),
          ])
        )
      : {},
    sites: sites.map((s) => ({ id: s.id, libelle: s.libelle, adresse: s.adresse, ville: s.ville })),
    vehicules: vehicules
      .filter((v) => v.immatriculation)
      .map((v) => ({ plaque: v.immatriculation, modele: v.modele, categorie: v.categorie })),
  });
}
