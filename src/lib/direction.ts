import { NextResponse } from "next/server";
import type { SessionPayload } from "@/lib/auth";
import { aLaPermission, type Permission } from "@/lib/permissions";
import { getSession } from "@/lib/session";

/**
 * Garde des lectures mobiles de la direction. src/proxy.ts filtre déjà ces
 * chemins ; la vérification est refaite ici pour qu'une règle oubliée
 * là-bas ne suffise pas à ouvrir des données.
 */
export async function gardeDirection(
  permission: Permission
): Promise<{ session: SessionPayload; refus?: undefined } | { session?: undefined; refus: NextResponse }> {
  const session = await getSession();
  if (!session) return { refus: NextResponse.json({ error: "Non authentifié" }, { status: 401 }) };
  if (!aLaPermission(session.role, permission)) {
    return { refus: NextResponse.json({ error: "Accès refusé" }, { status: 403 }) };
  }
  return { session };
}
