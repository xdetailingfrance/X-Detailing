import { NextResponse } from "next/server";
import { passeDeNuitPro } from "@/lib/suiviPro";

/**
 * La passe de nuit de l'Espace Pro, déclenchée par Vercel Cron.
 *
 * Même garde que les rappels SMS : sans CRON_SECRET la route reste fermée,
 * pour qu'on ne puisse pas déclencher une vague de relances depuis
 * l'extérieur.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return NextResponse.json({ error: "CRON_SECRET non configuré" }, { status: 503 });
  }
  if (request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  }
  return NextResponse.json(await passeDeNuitPro());
}
