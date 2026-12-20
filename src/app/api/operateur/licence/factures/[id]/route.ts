import { NextResponse } from "next/server";
import { factureReseauPdf } from "@/lib/factureReseauPdf";
import { licencieConnecte } from "@/lib/licenceConnectee";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const licencie = await licencieConnecte();
  if (!licencie) return NextResponse.json({ error: "Réservé aux licenciés." }, { status: 403 });
  const pdf = await factureReseauPdf((await params).id, licencie.id);
  if (!pdf) return NextResponse.json({ error: "Facture introuvable." }, { status: 404 });
  return new Response(pdf.octets as BodyInit, { headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${pdf.nom}"`, "Cache-Control": "private, no-store" } });
}
