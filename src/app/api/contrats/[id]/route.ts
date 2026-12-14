import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { aLaPermission } from "@/lib/permissions";
import { changerStatutContrat } from "@/lib/entreprises";
import { journaliser } from "@/lib/audit";
import { LIBELLE_STATUT_CONTRAT, type StatutContrat } from "@/lib/pro";

const STATUTS = Object.keys(LIBELLE_STATUT_CONTRAT) as StatutContrat[];

/** Suspendre, activer, terminer : un changement d'état, sans nouvelle version. */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  if (!aLaPermission(session.role, "pro")) return NextResponse.json({ error: "Accès refusé" }, { status: 403 });

  const { id } = await params;
  const corps = await request.json().catch(() => null);
  const statut = String(corps?.statut ?? "") as StatutContrat;
  if (!STATUTS.includes(statut)) return NextResponse.json({ error: "Statut inconnu" }, { status: 400 });

  await changerStatutContrat(id, statut);
  await journaliser({
    acteur: session,
    action: "CONTRAT_PRO_STATUT",
    entite: "Contrat",
    entiteId: id,
    details: LIBELLE_STATUT_CONTRAT[statut],
  });
  return NextResponse.json({ ok: true });
}
