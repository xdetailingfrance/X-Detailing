import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { journaliser } from "@/lib/audit";
import { retirerIndisponibilite } from "@/lib/indisponibilites";

export async function DELETE(_request: Request, { params }: { params: Promise<{ indispoId: string }> }) {
  const session = await getSession();
  if (!session?.operateurId) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  const { indispoId } = await params;

  // Le filtre par opérateur vient de la session : un identifiant deviné ne
  // libère que ses propres jours.
  const resultat = await retirerIndisponibilite(indispoId, session.operateurId);
  if (!resultat.ok) return NextResponse.json({ error: resultat.erreur }, { status: 404 });

  await journaliser({
    acteur: session,
    action: "INDISPONIBILITE_LEVEE",
    entite: "Operateur",
    entiteId: session.operateurId,
    details: indispoId,
  });
  return NextResponse.json(resultat.valeur);
}
