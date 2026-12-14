import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { aLaPermission } from "@/lib/permissions";
import { remplacerGrille, remplacerSupplements } from "@/lib/entreprises";
import { journaliser } from "@/lib/audit";

/**
 * La grille de prix du contrat, remplacée en bloc.
 *
 * C'est le seul endroit où un prix professionnel se fixe, et il n'est
 * accessible qu'à la direction : le pro, lui, ne modifie jamais ce qui le
 * facture.
 */
export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  if (!aLaPermission(session.role, "pro")) return NextResponse.json({ error: "Accès refusé" }, { status: 403 });

  const { id } = await params;
  const corps = await request.json().catch(() => null);
  if (!Array.isArray(corps?.tarifs)) return NextResponse.json({ error: "Grille attendue" }, { status: 400 });

  const grille = await remplacerGrille(
    id,
    corps.tarifs.map((t: Record<string, unknown>) => ({
      packId: String(t.packId ?? ""),
      categorie: t.categorie ? String(t.categorie) : null,
      prixHt: Number(t.prixHt ?? 0),
      dureeMinutes: Number(t.dureeMinutes ?? 0),
    }))
  );
  if (!grille.ok) return NextResponse.json({ error: grille.erreur }, { status: 400 });

  if (Array.isArray(corps.supplements)) {
    await remplacerSupplements(
      id,
      corps.supplements.map((s: Record<string, unknown>) => ({
        libelle: String(s.libelle ?? ""),
        prixHt: Number(s.prixHt ?? 0),
      }))
    );
  }

  await journaliser({
    acteur: session,
    action: "GRILLE_PRO_MODIFIEE",
    entite: "Contrat",
    entiteId: id,
    details: `${grille.valeur.lignes} ligne(s)`,
  });
  return NextResponse.json({ ok: true });
}
