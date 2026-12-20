import { after, NextResponse } from "next/server";
import { elargirAlertesEchues } from "@/lib/alertes";
import { accueilClient, compteClient } from "@/lib/espaceClient";

export async function GET() {
  const compte = await compteClient();
  if (!compte) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  after(elargirAlertesEchues);
  return NextResponse.json(await accueilClient(compte));
}
