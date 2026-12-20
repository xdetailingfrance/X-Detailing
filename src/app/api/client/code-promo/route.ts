import { NextResponse } from "next/server";
import { verifierCode } from "@/lib/codePromo";
import { compteClient } from "@/lib/espaceClient";
import { limiteur } from "@/lib/limite";

const tropDAppels = limiteur(20, 60_000);

// Ce que vaut un code, avant de réserver. La réservation le revérifie.
export async function POST(request: Request) {
  const compte = await compteClient();
  if (!compte) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  if (tropDAppels(request)) return NextResponse.json({ error: "Trop d'essais. Patientez un instant." }, { status: 429 });
  const body = await request.json().catch(() => null);
  const verdict = await verifierCode(typeof body?.code === "string" ? body.code : "", compte);
  return verdict.ok
    ? NextResponse.json({ code: verdict.code, pourcent: verdict.pourcent })
    : NextResponse.json({ error: verdict.erreur }, { status: 400 });
}
