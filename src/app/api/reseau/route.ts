import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { gardeDirection } from "@/lib/direction";
import { jourParis } from "@/lib/heure";
import { chiffresReseau } from "@/lib/partsReseau";

/** Le réseau en un écran, pour l'application de la direction. */
export async function GET(request: Request) {
  const { refus } = await gardeDirection("reseau");
  if (refus) return refus;
  const demande = new URL(request.url).searchParams.get("mois") ?? "";
  const mois = /^\d{4}-(0[1-9]|1[0-2])$/.test(demande) ? demande : jourParis(new Date()).slice(0, 7);
  const [chiffres, licencies] = await Promise.all([
    chiffresReseau(mois),
    db.licencie.findMany({ orderBy: { createdAt: "desc" }, select: { id: true, prenom: true, nom: true, ville: true, villeSouhaitee: true, statut: true, stripePret: true } }),
  ]);
  return NextResponse.json({ ...chiffres, licencies });
}
