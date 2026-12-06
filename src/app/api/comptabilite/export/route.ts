import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSession } from "@/lib/session";
import { aLaPermission } from "@/lib/permissions";
import { journaliser } from "@/lib/audit";
import {
  contenuDuMois,
  genererDossierMensuel,
  nomDossier,
  type Perimetre,
} from "@/lib/comptabilite";

const PERIMETRES: Perimetre[] = ["CLIENTS", "FOURNISSEURS", "TOUT"];

/**
 * Dossier comptable du mois, en un seul PDF.
 *
 * L'export est enregistré à l'historique : savoir ce qui a déjà été
 * transmis évite d'envoyer deux fois le même mois, ou de croire l'avoir
 * fait. Il reste reproductible — des pièces arrivent souvent en retard.
 */
export async function GET(request: Request) {
  const session = await getSession();
  if (!session || !aLaPermission(session.role, "finances")) {
    return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const mois = searchParams.get("mois") ?? "";
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mois)) {
    return NextResponse.json({ error: "mois invalide (AAAA-MM)" }, { status: 400 });
  }
  const perimetre = (searchParams.get("perimetre") ?? "TOUT") as Perimetre;
  if (!PERIMETRES.includes(perimetre)) {
    return NextResponse.json({ error: "périmètre invalide" }, { status: 400 });
  }

  const dossier = await genererDossierMensuel(mois, perimetre);
  const contenu = await contenuDuMois(mois);

  await db.exportComptable.create({
    data: {
      mois,
      perimetre,
      nbFacturesClients: dossier.nbClients,
      nbFacturesFournisseurs: dossier.nbFournisseurs,
      totalClients: perimetre === "FOURNISSEURS" ? 0 : contenu.totalClients,
      totalFournisseurs: perimetre === "CLIENTS" ? 0 : contenu.totalFournisseurs,
      generePar: session.email,
    },
  });
  await journaliser({
    acteur: session,
    action: "EXPORT_COMPTABLE",
    entite: "ExportComptable",
    entiteId: mois,
    details: { perimetre, clients: dossier.nbClients, fournisseurs: dossier.nbFournisseurs, manquantes: dossier.manquantes },
  });

  return new Response(dossier.pdf as BodyInit, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${nomDossier(mois, perimetre)}"`,
      // Jamais mis en cache : le dossier change dès qu'une pièce arrive.
      "Cache-Control": "no-store",
      // Les pièces absentes du stockage, pour que l'écran puisse le dire.
      "X-Pieces-Manquantes": String(dossier.manquantes.length),
    },
  });
}
