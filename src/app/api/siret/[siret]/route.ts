import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { aLaPermission } from "@/lib/permissions";
import { chercherSiret } from "@/lib/siret";

/** Pré-remplissage d'une fiche société depuis le registre public. */
export async function GET(_request: Request, { params }: { params: Promise<{ siret: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  if (!aLaPermission(session.role, "pro")) return NextResponse.json({ error: "Accès refusé" }, { status: 403 });

  const { siret } = await params;
  const fiche = await chercherSiret(siret);
  if (!fiche) {
    return NextResponse.json(
      { error: "Aucune société trouvée. Saisissez les informations à la main." },
      { status: 404 }
    );
  }
  return NextResponse.json(fiche);
}
