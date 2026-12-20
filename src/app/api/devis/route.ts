import { NextResponse } from "next/server";
import { db, genToken, premierEvenement } from "@/lib/db";
import { devisAvecRelations } from "@/lib/queries";
import { getSession } from "@/lib/session";
import { journaliser } from "@/lib/audit";
import { detailsJournal, envoyerDevis, preparerDevis, trouverDevis } from "@/lib/devis";

// Création d'un devis par le commercial ou le directeur. Le total est établi
// par le serveur (src/lib/devis.ts), jamais repris de l'affichage.
export async function POST(request: Request) {
  const session = await getSession();
  if (!session || session.role === "OPERATEUR" || session.role === "COMPTABLE") {
    return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
  }

    const body = await request.json().catch(() => null);
    if (!body) return NextResponse.json({ error: "corps invalide" }, { status: 400 });

  const prepare = await preparerDevis(body);
  if (!prepare.ok) {
    return NextResponse.json(
      { error: prepare.error, ...(prepare.creneaux ? { creneaux: prepare.creneaux } : {}) },
      { status: prepare.statut }
    );
  }

  const devis = await db.devis.create({
    data: {
      token: genToken(),
      ...prepare.donnees,
      creeParUtilisateurId: session.sub,
      historique: premierEvenement("Devis créé."),
    },
  });
  await journaliser({ acteur: session, action: "DEVIS_CREE", entite: "Devis", entiteId: devis.id, details: detailsJournal(prepare.donnees) });

  /*
   * Envoi immédiat quand la direction le demande. L'échec n'annule pas le
   * devis — il est créé, chiffré, consultable — mais il est dit : « envoyé »
   * sans destinataire joignable est ce qui fait perdre une affaire sans le
   * savoir.
   */
  let envoi: { envoye: boolean; erreur?: string } | null = null;
  if (body.envoyer === true) {
    const complet = await trouverDevis(devis.id);
    if (complet) {
      const resultat = await envoyerDevis(complet);
      envoi = resultat.ok ? resultat.envoi : { envoye: false, erreur: resultat.error };
      if (resultat.ok) {
        await journaliser({ acteur: session, action: "DEVIS_ENVOYE", entite: "Devis", entiteId: devis.id });
      }
    }
  }

    return NextResponse.json({ ...(await devisAvecRelations(devis.id)), envoi }, { status: 201 });
}

