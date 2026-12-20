import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { gardeDirection } from "@/lib/direction";
import { listerFactures } from "@/lib/facturation";
import { statutPaiement } from "@/lib/pro";
import { FACTURE_PAR_XD } from "@/lib/reseau";

export async function GET() {
  const { refus } = await gardeDirection("finances");
  if (refus) return refus;
  const [factures, total] = await Promise.all([
    listerFactures(100),
    db.rendezVous.count({ where: { numeroFacture: { not: null }, ...FACTURE_PAR_XD } }),
  ]);
  return NextResponse.json({
    total,
    // Par date de prestation : `listerFactures` trie sur l'encaissement, que
    // les factures professionnelles n'ont pas.
    factures: factures.sort((a, b) => b.dateHeure.getTime() - a.dateHeure.getTime()).map((f) => {
      // Un particulier est facturé une fois encaissé ; un professionnel
      // règle après, et c'est la somme de ses virements qui fait foi.
      const encaisse = f.entreprise
        ? f.paiements.reduce((s, p) => s + p.montant, 0)
        : f.paiementConfirmeAt
          ? f.prixTotal
          : 0;
      return {
        id: f.id,
        token: f.suiviToken,
        numero: f.numeroFacture,
        client: f.entreprise?.raisonSociale ?? `${f.client.prenom} ${f.client.nom}`.trim(),
        date: f.dateHeure,
        echeance: f.dateEcheance,
        montant: f.prixTotal,
        statut: statutPaiement(f.prixTotal, encaisse, f.dateEcheance),
      };
    }),
  });
}
