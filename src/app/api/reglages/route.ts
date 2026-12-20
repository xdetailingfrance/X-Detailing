import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSession } from "@/lib/session";
import { journaliser } from "@/lib/audit";
import { DELAI_REGLABLE } from "@/lib/delaiReponse";

/**
 * Réglages de commission.
 *
 * Réservé au gérant : le taux de licence décide de ce que chaque opérateur
 * reverse, ce n'est pas un réglage d'affichage.
 *
 * Modifier le taux ne touche aucune prestation passée : elles portent le
 * leur, figé à la clôture.
 */
export async function PATCH(request: Request) {
  const session = await getSession();
  if (!session || session.role !== "OWNER") {
    return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  const data: { commissionActive?: boolean; tauxCommissionDefaut?: number; tamponTrajetMinutes?: number; delaiAcceptationMinutes?: number } = {};

  /*
   * Temps de route proposé par défaut aux nouveaux contrats professionnels.
   *
   * Il ne touche aucun contrat existant : chacun porte le sien, et changer
   * ce réglage ne doit pas déplacer les disponibilités déjà annoncées à un
   * client. C'est une valeur de départ, pas une règle rétroactive.
   */
  if (body?.tamponTrajetMinutes != null) {
    const tampon = Number(body.tamponTrajetMinutes);
    if (!Number.isInteger(tampon) || tampon < 0 || tampon > 240) {
      return NextResponse.json({ error: "Temps de route hors limites (0 à 240 minutes)." }, { status: 400 });
    }
    data.tamponTrajetMinutes = tampon;
  }

  // Vaut pour les demandes à venir : une demande partie garde son heure.
  if (body?.delaiAcceptationMinutes != null) {
    const delai = Number(body.delaiAcceptationMinutes);
    if (!Number.isInteger(delai) || delai < DELAI_REGLABLE.min || delai > DELAI_REGLABLE.max) {
      return NextResponse.json({ error: `Délai hors limites (${DELAI_REGLABLE.min} à ${DELAI_REGLABLE.max} minutes).` }, { status: 400 });
    }
    data.delaiAcceptationMinutes = delai;
  }

  if (typeof body?.commissionActive === "boolean") data.commissionActive = body.commissionActive;
  if (body?.tauxCommissionDefaut != null) {
    const taux = Number(body.tauxCommissionDefaut);
    // Saisi en pourcentage dans l'interface, stocké en fraction.
    if (!Number.isFinite(taux) || taux < 0 || taux > 100) {
      return NextResponse.json({ error: "Taux hors limites (0 à 100 %)." }, { status: 400 });
    }
    data.tauxCommissionDefaut = Math.round(taux * 100) / 10000;
  }
  if (Object.keys(data).length === 0) {
    return NextResponse.json({ error: "Rien à modifier." }, { status: 400 });
  }

  const reglages = await db.reglages.upsert({
    where: { verrou: 1 },
    update: data,
    create: { verrou: 1, ...data },
  });
  await journaliser({
    acteur: session,
    action: "REGLAGES_COMMISSION",
    entite: "Reglages",
    entiteId: "1",
    details: {
      commissionActive: reglages.commissionActive,
      delaiAcceptationMinutes: reglages.delaiAcceptationMinutes,
      tauxDefaut: reglages.tauxCommissionDefaut.toNumber(),
    },
  });
  return NextResponse.json({
    commissionActive: reglages.commissionActive,
    tauxCommissionDefaut: reglages.tauxCommissionDefaut.toNumber(),
  });
}
