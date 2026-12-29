import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { aLaPermission } from "@/lib/permissions";
import { journaliser } from "@/lib/audit";
import { retirerIndisponibilite } from "@/lib/indisponibilites";

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string; indispoId: string }> }
) {
  const { id, indispoId } = await params;
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  const sien = session.operateurId === id;
  const direction = aLaPermission(session.role, "operateurs");
  if (!sien && !direction) {
    return NextResponse.json({ error: "Ce ne sont pas vos jours." }, { status: 403 });
  }

  // Le filtre par opérateur n'est pas décoratif : sans lui, l'identifiant
  // d'un blocage suffirait à libérer le congé de quelqu'un d'autre.
  const resultat = await retirerIndisponibilite(indispoId, direction ? undefined : id);
  if (!resultat.ok) return NextResponse.json({ error: resultat.erreur }, { status: 404 });

  await journaliser({
    acteur: session,
    action: "INDISPONIBILITE_LEVEE",
    entite: "Operateur",
    entiteId: id,
    details: indispoId,
  });
  return NextResponse.json(resultat.valeur);
}
