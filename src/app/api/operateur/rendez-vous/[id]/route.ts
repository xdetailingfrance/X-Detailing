import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { dossierRdv } from "@/lib/mobile";
import { rendezVousAvecRelations } from "@/lib/queries";
import { getSession } from "@/lib/session";

// Le dossier d'un rendez-vous, pour l'opérateur à qui il est affecté. Un
// dossier d'un collègue répond comme un dossier inexistant.
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session?.operateurId) {
    return NextResponse.json({ error: "Non authentifié comme opérateur" }, { status: 401 });
  }
  const { id } = await params;
  const rdv = await rendezVousAvecRelations(id);
  if (!rdv || rdv.operateurId !== session.operateurId) {
    return NextResponse.json({ error: "introuvable" }, { status: 404 });
  }
  const email = rdv.entrepriseId ? null : rdv.client.email?.trim().toLowerCase();
  const [messages, comptes] = await Promise.all([
    db.messagePrestation.findMany({ where: { rendezVousId: rdv.id }, orderBy: { createdAt: "asc" }, select: { id: true, texte: true } }),
    // Son compte lui ouvre ce lavage : il en suit la prestation en direct.
    email ? db.utilisateur.count({ where: { role: "CLIENT", email } }) : 0,
  ]);
  return NextResponse.json({ ...dossierRdv(rdv), messages, suitEnDirect: !rdv.entrepriseId && (Boolean(rdv.reserveParId) || comptes > 0) });
}
