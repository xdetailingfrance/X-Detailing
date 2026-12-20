import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { etapesDuRdv } from "@/lib/mobile";
import { transmettreMessage } from "@/lib/notificationsRdv";
import { rendezVousAvecRelations } from "@/lib/queries";
import { getSession } from "@/lib/session";

const MESSAGES_MAX = 20;
const EN_COURS = ["EN_ROUTE", "ARRIVE", "CONTROLE", "PHOTOS_AVANT", "LAVAGE", "PHOTOS_APRES", "PAIEMENT"];

/**
 * Ce que l'opérateur partage en direct avec son client : les gestes cochés,
 * et un mot. Écriture directe, comme la position : ce n'est pas une
 * transition d'état, et cocher une case ne doit pas entrer en conflit avec
 * une photo qui part au même moment.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session?.operateurId) return NextResponse.json({ error: "Non authentifié comme opérateur" }, { status: 401 });
  const rdv = await rendezVousAvecRelations((await params).id);
  if (!rdv) return NextResponse.json({ error: "introuvable" }, { status: 404 });
  if (rdv.operateurId !== session.operateurId) {
    return NextResponse.json({ error: "Ce rendez-vous n'est pas affecté à votre compte." }, { status: 403 });
  }
  if (!EN_COURS.includes(rdv.statut)) return NextResponse.json({ error: "La prestation n'est pas en cours." }, { status: 409 });

  const body = await request.json().catch(() => null);
  if (Array.isArray(body?.etapesFaites)) {
    const faites = etapesDuRdv(rdv).filter((e) => body.etapesFaites.includes(e));
    await db.rendezVous.update({ where: { id: rdv.id }, data: { etapesFaites: faites } });
    return NextResponse.json({ ok: true });
  }
  const texte = typeof body?.message === "string" ? body.message.trim().slice(0, 300) : "";
  if (!texte) return NextResponse.json({ error: "Message vide." }, { status: 400 });
  if ((await db.messagePrestation.count({ where: { rendezVousId: rdv.id } })) >= MESSAGES_MAX) {
    return NextResponse.json({ error: "Beaucoup de messages déjà : appelez plutôt votre client." }, { status: 429 });
  }
  await db.messagePrestation.create({ data: { rendezVousId: rdv.id, texte } });
  await transmettreMessage(rdv, texte);
  return NextResponse.json({ ok: true }, { status: 201 });
}
