import { NextResponse } from "next/server";
import { compterNonLues, contextePro, notificationsDe } from "@/lib/espacePro";
import { marquerLues } from "@/lib/notificationsPro";

export async function GET() {
  const ctx = await contextePro();
  if (!ctx) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  const [liste, nonLues] = await Promise.all([
    notificationsDe(ctx.utilisateurId),
    compterNonLues(ctx.utilisateurId),
  ]);
  return NextResponse.json({ notifications: liste, nonLues });
}

/** Marquer lu — jamais les notifications de quelqu'un d'autre. */
export async function POST(request: Request) {
  const ctx = await contextePro();
  if (!ctx) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  const corps = (await request.json().catch(() => null)) as { ids?: string[] } | null;
  const lues = await marquerLues(ctx.utilisateurId, corps?.ids);
  return NextResponse.json({ lues });
}
