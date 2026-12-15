import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { aLaPermission } from "@/lib/permissions";
import { contresignerContrat } from "@/lib/entreprises";
import { notifierEntreprise } from "@/lib/notificationsPro";
import { journaliser } from "@/lib/audit";

/**
 * La contresignature de X Detailing.
 *
 * Elle n'ouvre ni ne ferme rien : le contrat permettait déjà de réserver.
 * Ce qu'elle produit, c'est un exemplaire signé des deux côtés — et c'est
 * à ce moment-là seulement que le client est prévenu qu'il peut le
 * récupérer.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  if (!aLaPermission(session.role, "pro")) return NextResponse.json({ error: "Accès refusé" }, { status: 403 });

  const { id } = await params;
  const corps = (await request.json().catch(() => null)) as { signataire?: string; signature?: string } | null;

  const resultat = await contresignerContrat(
    id,
    String(corps?.signataire ?? ""),
    String(corps?.signature ?? "")
  );
  if (!resultat.ok) return NextResponse.json({ error: resultat.erreur }, { status: 400 });

  if (resultat.valeur.complet) {
    await notifierEntreprise(resultat.valeur.entrepriseId, "contrat", {
      type: "CONTRAT",
      titre: "Votre contrat est signé des deux parties",
      corps: "L'exemplaire signé est disponible dans votre espace.",
      lien: "/espace-pro/contrat",
    });
  }

  await journaliser({
    acteur: session,
    action: "CONTRAT_PRO_CONTRESIGNE",
    entite: "Contrat",
    entiteId: id,
    details: resultat.valeur.complet ? "Signé des deux parties" : "En attente de la signature du client",
  });
  return NextResponse.json(resultat.valeur);
}
