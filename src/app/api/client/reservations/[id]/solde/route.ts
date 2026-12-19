import { NextResponse } from "next/server";
import { ConflitDeVersion } from "@/lib/db";
import { compteClient, payerSolde } from "@/lib/espaceClient";

// Le client règle son solde depuis l'application, par carte.
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const compte = await compteClient();
  if (!compte) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  try {
    const r = await payerSolde(compte, (await params).id, new URL(request.url).origin);
    return "url" in r ? NextResponse.json(r) : NextResponse.json({ error: r.error }, { status: r.status });
  } catch (e) {
    if (e instanceof ConflitDeVersion) return NextResponse.json({ error: "Votre opérateur met le dossier à jour. Réessayez." }, { status: 409 });
    console.error("Stripe : paiement du solde impossible", e);
    return NextResponse.json({ error: "Le paiement sécurisé est momentanément indisponible. Réessayez, ou réglez sur place." }, { status: 502 });
  }
}
