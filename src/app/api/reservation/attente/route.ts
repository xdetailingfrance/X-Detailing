import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { limiteur } from "@/lib/limite";

const tropDAppels = limiteur(6, 60_000);

/**
 * « Prévenez-moi quand vous arrivez. » L'adresse e-mail et la commune, rien
 * d'autre : ni nom, ni rue. La réponse est la même pour une adresse déjà
 * inscrite, pour ne rien apprendre à qui en essaierait d'autres.
 */
export async function POST(request: Request) {
  if (tropDAppels(request)) return NextResponse.json({ error: "Trop de demandes. Patientez un instant." }, { status: 429 });
  const body = await request.json().catch(() => null);
  const lire = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  const email = lire(body?.email, 160).toLowerCase();
  const ville = lire(body?.ville, 80);
  const codePostal = lire(body?.codePostal, 10);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return NextResponse.json({ error: "Cette adresse e-mail n'est pas valable." }, { status: 400 });
  if (!ville) return NextResponse.json({ error: "Indiquez votre ville." }, { status: 400 });
  const inscription = { email, ville, codePostal };
  await db.inscriptionAttente.createMany({ data: [inscription], skipDuplicates: true });
  return NextResponse.json({ ok: true }, { status: 201 });
}
