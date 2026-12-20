import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { estRolePro } from "@/lib/pro";
import { PERMISSIONS_PAR_ROLE, PERMISSIONS_PRO } from "@/lib/permissions";
import { getSession } from "@/lib/session";

// Qui est connecté, et ce que l'application doit lui montrer. Les
// permissions ne servent qu'à l'affichage : chaque route revérifie.
export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });

  const [operateur, entreprise, utilisateur] = await Promise.all([
    session.operateurId
      ? db.operateur.findUnique({ where: { id: session.operateurId }, select: { id: true, prenom: true, nom: true, licencie: { select: { id: true } } } })
      : null,
    session.entrepriseId
      ? db.entreprise.findFirst({
          where: { id: session.entrepriseId, archiveeLe: null },
          select: { raisonSociale: true },
        })
      : null,
    db.utilisateur.findUnique({ where: { id: session.sub }, select: { prenom: true, nom: true, telephone: true } }),
  ]);

  return NextResponse.json({
    email: session.email,
    role: session.role,
    nom: operateur?.prenom ?? utilisateur?.prenom ?? utilisateur?.nom ?? null,
    operateur: operateur && { ...operateur, licencie: Boolean(operateur.licencie) },
    entreprise,
    client:
      session.role === "CLIENT"
        ? { prenom: utilisateur?.prenom ?? "", nom: utilisateur?.nom ?? "", telephone: utilisateur?.telephone ?? "" }
        : null,
    permissions: estRolePro(session.role) ? PERMISSIONS_PRO[session.role] : PERMISSIONS_PAR_ROLE[session.role],
  });
}
