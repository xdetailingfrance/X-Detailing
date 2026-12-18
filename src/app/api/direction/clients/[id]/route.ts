import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { gardeDirection } from "@/lib/direction";
import { ligneRdv } from "@/lib/mobile";
import { aLaPermission } from "@/lib/permissions";
import { listerRendezVousAvecRelations } from "@/lib/queries";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { session, refus } = await gardeDirection("clients");
  if (refus) return refus;
  const { id } = await params;
  const client = await db.client.findUnique({
    where: { id },
    include: {
      entreprise: { select: { raisonSociale: true } },
      adresses: { where: { actif: true }, orderBy: { createdAt: "asc" } },
      vehicules: { orderBy: { createdAt: "desc" } },
    },
  });
  if (!client) return NextResponse.json({ error: "introuvable" }, { status: 404 });
  const rdvs = aLaPermission(session.role, "planning") ? await listerRendezVousAvecRelations({ clientId: id }) : [];
  return NextResponse.json({
    id: client.id,
    nom: client.entreprise?.raisonSociale ?? `${client.prenom} ${client.nom}`.trim(),
    pro: Boolean(client.entreprise),
    contact: `${client.prenom} ${client.nom}`.trim(),
    telephone: client.telephone,
    email: client.email,
    adresses: client.adresses.map((a) => ({ id: a.id, adresse: a.adresse, ville: a.ville, codePostal: a.codePostal })),
    vehicules: client.vehicules.map((v) => ({
      id: v.id,
      nom: [v.marque, v.modele].filter(Boolean).join(" ") || null,
      categorie: v.categorie,
      immatriculation: v.immatriculation,
    })),
    rendezVous: rdvs.reverse().slice(0, 50).map(ligneRdv),
  });
}
