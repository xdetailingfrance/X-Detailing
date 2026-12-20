import { secteurReseauDeLAdresse } from "@/lib/reseau";
import { NextResponse } from "next/server";
import { contextePro, contratApplicable, entrepriseDuContexte } from "@/lib/espacePro";
import { creneauxDisponibles } from "@/lib/disponibilites";
import { tarifApplicable } from "@/lib/reservationPro";
import type { CategorieVehicule } from "@/lib/types";

/**
 * Les créneaux libres, pour un professionnel.
 *
 * La réponse ne contient QUE des heures libres. Aucune information sur ce
 * qui occupe les autres n'est calculée ici, donc rien de tel ne peut fuir —
 * ni dans le corps, ni dans un champ oublié, ni dans l'onglet réseau. Le
 * navigateur grise ce qu'il ne reçoit pas, sans savoir pourquoi.
 */
export async function GET(request: Request) {
  const ctx = await contextePro();
  if (!ctx) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const jour = searchParams.get("jour") ?? "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(jour)) return NextResponse.json({ error: "Jour invalide" }, { status: 400 });

  const entreprise = await entrepriseDuContexte(ctx);
  const contrat = entreprise ? await contratApplicable(entreprise.id) : null;
  if (!entreprise || !contrat) return NextResponse.json({ creneaux: [] });

  // La durée vient du contrat, pas du navigateur : un créneau réservé sur
  // une durée annoncée trop courte empiéterait sur le suivant.
  const packId = searchParams.get("packId");
  const site = searchParams.get("site");
  const categorie = (searchParams.get("categorie") ?? "BERLINE") as CategorieVehicule;
  const tarif = packId ? tarifApplicable(contrat, packId, categorie) : null;
  if (packId && !tarif) return NextResponse.json({ creneaux: [] });

  const creneaux = await creneauxDisponibles(jour, tarif?.dureeMinutes ?? 120, undefined, {
    secteurReseauId: site && entreprise.clientId ? await secteurReseauDeLAdresse(site) : null,
    pro: true,
    tamponMinutes: contrat.tamponTrajetMinutes,
    delaiMinimumMinutes: contrat.delaiMinHeures * 60,
    horizonJours: contrat.horizonJours,
  });
  return NextResponse.json({ creneaux });
}
