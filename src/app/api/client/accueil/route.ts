import { NextResponse } from "next/server";
import { accueilClient, compteClient } from "@/lib/espaceClient";

export async function GET() {
  const compte = await compteClient();
  if (!compte) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  return NextResponse.json(await accueilClient(compte));
}
