import { NextResponse } from "next/server";
import { contextePro, entrepriseDuContexte, facturesDeLEntreprise, reglementFacture } from "@/lib/espacePro";
import { aLaPermissionPro } from "@/lib/permissions";

export async function GET() {
  const ctx = await contextePro();
  if (!ctx) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  if (ctx.role !== "DIRECTION" && !aLaPermissionPro(ctx.role, "factures")) {
    return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
  }
  if (!(await entrepriseDuContexte(ctx))) return NextResponse.json({ error: "Espace fermé" }, { status: 403 });

  const factures = (await facturesDeLEntreprise(ctx, 100)).map((f) => {
    const reglement = reglementFacture(f);
    return {
      id: f.id,
      numero: f.numeroFacture,
      date: f.dateHeure,
      echeance: f.dateEcheance,
      vehicule: f.vehicule.immatriculation ?? f.vehicule.modele,
      prestation: f.pack.nom,
      ttc: f.prixTotal,
      reste: reglement.reste,
      statut: reglement.statut,
    };
  });
  return NextResponse.json({
    resteDu: Math.round(factures.reduce((s, f) => s + Math.max(0, f.reste), 0) * 100) / 100,
    factures,
  });
}
