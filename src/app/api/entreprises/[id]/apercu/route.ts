import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { aLaPermission } from "@/lib/permissions";
import { COOKIE_APERCU } from "@/lib/espacePro";
import { db } from "@/lib/db";
import { journaliser } from "@/lib/audit";

/**
 * Ouvrir l'espace d'un client en aperçu.
 *
 * Pose la société regardée dans un cookie de session, puis renvoie vers
 * l'Espace Pro. L'aperçu est en lecture seule : la direction voit ce que le
 * client voit, mais ne réserve pas à sa place.
 *
 * Le passage est consigné : regarder l'espace d'un client est une action,
 * pas un détail de navigation.
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  if (!aLaPermission(session.role, "pro")) return NextResponse.json({ error: "Accès refusé" }, { status: 403 });

  const { id } = await params;

  // Sortir de l'aperçu : un simple lien, puisque c'est un lien qui y entre.
  if (new URL(request.url).searchParams.get("fin")) {
    const sortie = NextResponse.redirect(new URL(`/back-office/espaces-pro/${id}`, request.url));
    sortie.cookies.delete(COOKIE_APERCU);
    return sortie;
  }
  const entreprise = await db.entreprise.findUnique({ where: { id }, select: { raisonSociale: true } });
  if (!entreprise) return NextResponse.json({ error: "Société inconnue" }, { status: 404 });

  await journaliser({
    acteur: session,
    action: "APERCU_ESPACE_PRO",
    entite: "Entreprise",
    entiteId: id,
    details: entreprise.raisonSociale,
  });

  const reponse = NextResponse.redirect(new URL("/espace-pro", request.url));
  reponse.cookies.set(COOKIE_APERCU, id, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    // Le temps de regarder, pas davantage : un aperçu oublié ferait croire
    // à la direction qu'elle est chez elle.
    maxAge: 3600,
  });
  return reponse;
}
