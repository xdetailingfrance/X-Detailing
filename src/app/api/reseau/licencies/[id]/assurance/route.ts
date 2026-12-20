import { NextResponse } from "next/server";
import { deposerAssurance } from "@/lib/assurance";
import { db } from "@/lib/db";
import { gardeDirection } from "@/lib/direction";
import { lirePieceComptable } from "@/lib/photos";

type Params = { params: Promise<{ id: string }> };
const TYPES: Record<string, string> = { pdf: "application/pdf", jpg: "image/jpeg", png: "image/png", webp: "image/webp" };

export async function GET(_request: Request, { params }: Params) {
  const { refus } = await gardeDirection("reseau");
  if (refus) return refus;
  const l = await db.licencie.findUnique({ where: { id: (await params).id }, select: { assuranceChemin: true } });
  const octets = l?.assuranceChemin ? await lirePieceComptable(l.assuranceChemin) : null;
  if (!l?.assuranceChemin || !octets) return NextResponse.json({ error: "Attestation introuvable." }, { status: 404 });
  return new Response(octets as BodyInit, { headers: { "Content-Type": TYPES[l.assuranceChemin.split(".").pop()!] ?? "application/octet-stream", "X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request, { params }: Params) {
  const { refus } = await gardeDirection("reseau");
  if (refus) return refus;
  const { id } = await params;
  const formulaire = await request.formData().catch(() => null);
  const fichier = formulaire?.get("assurance");
  if (!(fichier instanceof File) || !(await db.licencie.count({ where: { id } }))) return NextResponse.json({ error: "Choisissez un fichier." }, { status: 400 });
  const depot = await deposerAssurance(id, fichier, String(formulaire?.get("expireLe") ?? ""));
  return depot.ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: depot.error }, { status: 400 });
}
