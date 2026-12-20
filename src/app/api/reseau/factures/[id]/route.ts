import { NextResponse } from "next/server";
import { gardeDirection } from "@/lib/direction";
import { factureReseauPdf } from "@/lib/factureReseauPdf";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { refus } = await gardeDirection("reseau");
  if (refus) return refus;
  const pdf = await factureReseauPdf((await params).id);
  if (!pdf) return NextResponse.json({ error: "Facture introuvable." }, { status: 404 });
  return new Response(pdf.octets as BodyInit, { headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${pdf.nom}"`, "Cache-Control": "private, no-store" } });
}
