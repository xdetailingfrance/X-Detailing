import { NextResponse } from "next/server";
import { lireCoordonnees, supprimerCompte } from "@/lib/comptesClient";
import { db } from "@/lib/db";
import { compteClient } from "@/lib/espaceClient";

// Coordonnées du compte. Elles valent pour les prochaines réservations ; la
// fiche déjà ouverte suit, pour que l'opérateur appelle le bon numéro.
export async function PATCH(request: Request) {
  const compte = await compteClient();
  if (!compte) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  const coordonnees = lireCoordonnees(await request.json().catch(() => null));
  if (typeof coordonnees === "string") return NextResponse.json({ error: coordonnees }, { status: 400 });
  await db.$transaction(async (tx) => {
    await tx.utilisateur.update({ where: { id: compte.id }, data: coordonnees });
    if (compte.clientId) await tx.client.update({ where: { id: compte.clientId }, data: coordonnees });
  });
  return NextResponse.json({ ok: true });
}

// Suppression depuis l'application, exigée par l'App Store et Google Play.
export async function DELETE(request: Request) {
  const compte = await compteClient();
  if (!compte) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  const corps = await request.json().catch(() => null);
  const resultat = await supprimerCompte(compte, corps?.motDePasse);
  if (!resultat.ok) return NextResponse.json({ error: resultat.error }, { status: resultat.status });
  return NextResponse.json({ ok: true });
}
