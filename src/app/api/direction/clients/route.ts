import { NextResponse } from "next/server";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { gardeDirection } from "@/lib/direction";

const LIMITE = 100;

export async function GET(request: Request) {
  const { refus } = await gardeDirection("clients");
  if (refus) return refus;
  const { searchParams } = new URL(request.url);
  const q = (searchParams.get("q") ?? "").trim().slice(0, 60);
  const type = searchParams.get("type");
  const chiffres = q.replace(/\D/g, "");
  const contient = { contains: q, mode: "insensitive" as const };

  const where: Prisma.ClientWhereInput = {
    ...(type === "pros" ? { entreprise: { isNot: null } } : {}),
    ...(type === "particuliers" ? { entreprise: { is: null } } : {}),
    ...(q
      ? {
          OR: [
            { nom: contient },
            { prenom: contient },
            { email: contient },
            { entreprise: { is: { raisonSociale: contient } } },
            { adresses: { some: { ville: contient } } },
            ...(chiffres.length >= 4 ? [{ telephone: { contains: chiffres.slice(-4) } }] : []),
          ],
        }
      : {}),
  };
  const [total, pros, clients] = await Promise.all([
    db.client.count(),
    db.client.count({ where: { entreprise: { isNot: null } } }),
    db.client.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: LIMITE + 1,
      include: {
        entreprise: { select: { raisonSociale: true } },
        adresses: { where: { actif: true }, orderBy: { createdAt: "asc" }, take: 1, select: { ville: true } },
        vehicules: { orderBy: { createdAt: "desc" }, take: 1, select: { marque: true, modele: true } },
        rendezVous: {
          where: { statut: { not: "ANNULE" } },
          orderBy: { dateHeure: "desc" },
          take: 1,
          select: { dateHeure: true },
        },
        _count: { select: { rendezVous: { where: { statut: { not: "ANNULE" } } }, vehicules: true } },
      },
    }),
  ]);
  return NextResponse.json({
    total,
    pros,
    tronque: clients.length > LIMITE,
    clients: clients.slice(0, LIMITE).map((c) => ({
      id: c.id,
      nom: c.entreprise?.raisonSociale ?? `${c.prenom} ${c.nom}`.trim(),
      pro: Boolean(c.entreprise),
      telephone: c.telephone,
      ville: c.adresses[0]?.ville ?? null,
      vehicule: [c.vehicules[0]?.marque, c.vehicules[0]?.modele].filter(Boolean).join(" ") || null,
      nbVehicules: c._count.vehicules,
      nbRdv: c._count.rendezVous,
      dernierRdv: c.rendezVous[0]?.dateHeure ?? null,
    })),
  });
}
