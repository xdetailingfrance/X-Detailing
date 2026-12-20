import { NextResponse } from "next/server";
import { accepterDemande, lireDemande, refuserDemande } from "@/lib/alertes";
import { getSession } from "@/lib/session";

type Contexte = { params: Promise<{ id: string }> };
const nonAuthentifie = () => NextResponse.json({ error: "Non authentifié comme opérateur" }, { status: 401 });

export async function GET(_request: Request, { params }: Contexte) {
  const session = await getSession();
  if (!session?.operateurId) return nonAuthentifie();
  const demande = await lireDemande((await params).id, session.operateurId);
  return demande ? NextResponse.json(demande) : NextResponse.json({ error: "Cette demande ne vous est pas proposée." }, { status: 404 });
}

export async function POST(request: Request, { params }: Contexte) {
  const session = await getSession();
  if (!session?.operateurId) return nonAuthentifie();
  const { id } = await params;
  const corps = await request.json().catch(() => null);
  if (typeof corps?.accepter !== "boolean") return NextResponse.json({ error: "Réponse attendue" }, { status: 400 });
  const r = corps.accepter ? await accepterDemande(id, session.operateurId, session) : await refuserDemande(id, session.operateurId);
  return r.ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: r.erreur }, { status: r.statut });
}
