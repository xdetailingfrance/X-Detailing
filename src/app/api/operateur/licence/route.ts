import { NextResponse } from "next/server";
import { connectActif, lienInscription } from "@/lib/connect";
import { licencieConnecte, maLicence } from "@/lib/licenceConnectee";

/** Le licencié ne voit que son activité. L'équipe X Detailing n'a rien ici. */
export async function GET() {
  return NextResponse.json({ licence: await maLicence() });
}

/** Ouvre, ou reprend, son inscription chez Stripe. */
export async function POST(request: Request) {
  const l = await licencieConnecte();
  if (!l) return NextResponse.json({ error: "Réservé aux licenciés." }, { status: 403 });
  if (l.statut !== "ACTIF") return NextResponse.json({ error: "Votre compte est suspendu. Contactez X Detailing." }, { status: 403 });
  if (!connectActif()) return NextResponse.json({ error: "L'inscription aux paiements n'est pas encore ouverte. X Detailing vous préviendra." }, { status: 503 });
  try {
    return NextResponse.json({ url: await lienInscription(l.id, new URL(request.url).origin) });
  } catch (e) {
    console.error("Stripe : inscription du licencié impossible", l.id, e);
    return NextResponse.json({ error: "Stripe ne répond pas. Réessayez dans un instant." }, { status: 502 });
  }
}
