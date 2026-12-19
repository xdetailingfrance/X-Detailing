import { db } from "@/lib/db";

type Resultat = { ok: true } | { ok: false; status: number; error: string };

/** La note d'un client, de 1 à 5 : une seule fois, et après la prestation. */
export async function noterPrestation(rdv: { id: string; statut: string; noteClient?: number | null }, valeur: unknown): Promise<Resultat> {
  if (rdv.statut !== "TERMINE") return { ok: false, status: 400, error: "La prestation n'est pas encore clôturée." };
  const note = Number(valeur);
  if (!Number.isInteger(note) || note < 1 || note > 5) return { ok: false, status: 400, error: "note invalide" };
  // Écriture conditionnelle : une seule note, même en cas de double envoi.
  const ecrit = await db.rendezVous.updateMany({
    where: { id: rdv.id, noteClient: null },
    data: { noteClient: note, noteClientAt: new Date(), version: { increment: 1 } },
  });
  return ecrit.count ? { ok: true } : { ok: false, status: 400, error: "Une note a déjà été envoyée." };
}
