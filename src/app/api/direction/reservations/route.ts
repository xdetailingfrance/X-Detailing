import { NextResponse } from "next/server";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { gardeDirection } from "@/lib/direction";
import { debutJourParis } from "@/lib/heure";
import { ligneRdv } from "@/lib/mobile";
import { listerRendezVousAvecRelations } from "@/lib/queries";

const LIMITE = 100;

export async function GET(request: Request) {
  const { refus } = await gardeDirection("planning");
  if (refus) return refus;
  const { searchParams } = new URL(request.url);
  const vue = searchParams.get("vue") ?? "avenir";
  const q = (searchParams.get("q") ?? "").trim().slice(0, 60);
  const chiffres = q.replace(/\D/g, "");
  const aujourdhui = debutJourParis(new Date());

  const where: Prisma.RendezVousWhereInput = {
    ...(vue === "avenir" ? { dateHeure: { gte: aujourdhui }, statut: { not: "ANNULE" } } : {}),
    ...(vue === "passees" ? { dateHeure: { lt: aujourdhui } } : {}),
    ...(q
      ? {
          OR: [
            { client: { nom: { contains: q, mode: "insensitive" } } },
            { client: { prenom: { contains: q, mode: "insensitive" } } },
            { entreprise: { raisonSociale: { contains: q, mode: "insensitive" } } },
            { vehicule: { immatriculation: { contains: q, mode: "insensitive" } } },
            { numeroFacture: { contains: q, mode: "insensitive" } },
            ...(chiffres.length >= 4 ? [{ client: { telephone: { contains: chiffres.slice(-4) } } }] : []),
          ],
        }
      : {}),
  };
  // Les identifiants d'abord, pour que « passées » rende les plus récentes
  // et non les cent premières de l'histoire de la maison.
  const ids = await db.rendezVous.findMany({
    where,
    select: { id: true },
    orderBy: { dateHeure: vue === "avenir" ? "asc" : "desc" },
    take: LIMITE + 1,
  });
  const rdvs = await listerRendezVousAvecRelations({ id: { in: ids.slice(0, LIMITE).map((r) => r.id) } });
  if (vue !== "avenir") rdvs.reverse();
  return NextResponse.json({ rendezVous: rdvs.map(ligneRdv), tronque: ids.length > LIMITE });
}
