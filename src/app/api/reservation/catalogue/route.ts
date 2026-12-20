import { after, NextResponse } from "next/server";
import { elargirAlertesEchues } from "@/lib/alertes";
import { zoneAnnoncee } from "@/lib/bareme";
import { JOURS_RESERVABLES } from "@/lib/disponibilites";
import { paiementEnLigneActif } from "@/lib/paiement";
import { optionsPubliques, packLePlusChoisi, prestationsPubliques } from "@/lib/prestationsPubliques";
import { TAUX_ACOMPTE } from "@/lib/rendezVous";

export const dynamic = "force-dynamic";

// Ce que la page d'accueil du site affiche, pour l'application. Public, comme
// elle. Le prix facturé reste recalculé à la réservation.
export async function GET() {
  after(elargirAlertesEchues);
  const [prestations, options, zone, plusChoisie] = await Promise.all([prestationsPubliques(), optionsPubliques(), zoneAnnoncee(), packLePlusChoisi()]);
  return NextResponse.json({
    prestations: prestations.map((p) => ({
      packId: p.packId,
      titre: p.titre,
      surtitre: p.surtitre,
      plusChoisie: p.packId === plusChoisie,
      accroche: p.accroche,
      lignes: p.lignes.map((l) => ({ type: l.type, texte: l.texte })),
      duree: p.duree,
      tarifs: p.tarifs,
      promotion: p.promotion ? { nom: p.promotion.nom, mention: p.promotion.mention } : null,
    })),
    options,
    zone,
    horizonJours: JOURS_RESERVABLES,
    tauxAcompte: TAUX_ACOMPTE,
    paiementEnLigne: paiementEnLigneActif(),
  });
}
