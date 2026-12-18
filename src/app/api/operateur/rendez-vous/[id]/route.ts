import { NextResponse } from "next/server";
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
  return NextResponse.json(dossierRdv(rdv));
}
