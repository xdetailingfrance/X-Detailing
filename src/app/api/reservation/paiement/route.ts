import { NextResponse } from "next/server";
import { constaterAcompte, fermerPageAcompte, libererReservation, paiementEnLigneActif, type MetadonneesReservation } from "@/lib/paiement";

// Retour du client après Stripe Checkout. Le statut est TOUJOURS relu
// auprès de Stripe : seul un acompte bloqué ou débité vaut
// réservation. ?annuler=1 (retour « annuler ») libère le créneau.
export async function GET(request: Request) {
  if (!paiementEnLigneActif()) return NextResponse.json({ error: "Paiement en ligne non configuré" }, { status: 404 });
  const { searchParams } = new URL(request.url);
  const sessionId = searchParams.get("session_id") ?? "";
  if (!/^cs_[A-Za-z0-9_]+$/.test(sessionId)) return NextResponse.json({ error: "Session invalide" }, { status: 400 });

    let session, etat;
    try {
      ({ session, etat } = await constaterAcompte(sessionId));
    } catch {
      return NextResponse.json({ error: "Session de paiement introuvable" }, { status: 404 });
    }
    const meta = (session.metadata ?? {}) as Partial<MetadonneesReservation>;

    if (etat) {
      return NextResponse.json({
        paye: true,
        packId: meta.packId,
        prenom: meta.prenom ?? "",
        confirmation: {
          reference: meta.reference ?? "",
          prestation: meta.prestation ?? "",
          options: meta.options ? meta.options.split(" + ") : [],
          quand: meta.quand ?? "",
          adresse: meta.adresse ?? "",
          prixTotal: Number(meta.prixTotal ?? 0),
          acompte: Number(meta.acompte ?? 0),
          paye: true,
          bloque: etat === "BLOQUE",
          smsEnvoye: false,
        },
      });
    }

    if (searchParams.get("annuler") === "1" && session.status === "open") {
      await fermerPageAcompte(session.id).catch(() => null);
      if (meta.rdvId) await libererReservation(meta.rdvId, "Paiement annulé par le client : créneau libéré.");
    }
    return NextResponse.json({ paye: false, statut: session.status });
}

