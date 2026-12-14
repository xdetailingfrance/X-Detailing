import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { aLaPermission } from "@/lib/permissions";
import { contratEnPdf } from "@/lib/contratImprimable";

/** Le contrat en PDF, côté direction : à relire, à envoyer, à faire signer. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  if (!aLaPermission(session.role, "pro")) return NextResponse.json({ error: "Accès refusé" }, { status: 403 });

  const { id } = await params;
  const document = await contratEnPdf(id);
  if (!document) return NextResponse.json({ error: "Contrat introuvable" }, { status: 404 });

  return new NextResponse(document.pdf as BodyInit, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${document.nom}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
