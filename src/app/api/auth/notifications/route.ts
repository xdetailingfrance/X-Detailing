import { NextResponse } from "next/server";
import { compterNonLues, notificationsDe } from "@/lib/espacePro";
import { marquerLues } from "@/lib/notificationsPro";
import { getSession } from "@/lib/session";

// Les notifications du compte connecté, quel que soit son rôle : c'est la
// cloche de l'application mobile.
export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  const [liste, nonLues] = await Promise.all([notificationsDe(session.sub), compterNonLues(session.sub)]);
  return NextResponse.json({
    nonLues,
    notifications: liste.map(({ id, type, titre, corps, lien, lu, createdAt }) => ({ id, type, titre, corps, lien, lu, createdAt })),
  });
}

export async function POST() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  return NextResponse.json({ lues: await marquerLues(session.sub) });
}
