import { NextResponse } from "next/server";
import { seDireDisponible, seRetirer } from "@/lib/laveursDisponibles";
import { getSession } from "@/lib/session";

const nonAuthentifie = () => NextResponse.json({ error: "Non authentifié comme opérateur" }, { status: 401 });

// « Je suis disponible » : l'opérateur donne sa position, elle écrase la
// précédente et ne vaut qu'une heure.
export async function PUT(request: Request) {
  const session = await getSession();
  if (!session?.operateurId) return nonAuthentifie();
  const corps = await request.json().catch(() => null);
  const { latitude, longitude } = corps ?? {};
  if (typeof latitude !== "number" || typeof longitude !== "number" || !(Math.abs(latitude) <= 90) || !(Math.abs(longitude) <= 180)) {
    return NextResponse.json({ error: "position invalide" }, { status: 400 });
  }
  await seDireDisponible(session.operateurId, latitude, longitude);
  return NextResponse.json({ ok: true });
}

export async function DELETE() {
  const session = await getSession();
  if (!session?.operateurId) return nonAuthentifie();
  await seRetirer(session.operateurId);
  return NextResponse.json({ ok: true });
}
