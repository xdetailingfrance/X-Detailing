/**
 * Codes promo de l'application. La remise s'ajoute à la promotion en cours :
 * elle porte sur le prix déjà remisé, options comprises, hors déplacement.
 */
import { chiffresTelephone } from "@/lib/clients";
import { db, type Tx } from "@/lib/db";
import type { CompteClient } from "@/lib/espaceClient";

type Verdict = { ok: true; code: string; pourcent: number } | { ok: false; erreur: string };

export async function verifierCode(saisie: string, compte: CompteClient, tx: Tx = db): Promise<Verdict> {
  const code = saisie.trim().toUpperCase().slice(0, 30);
  const promo = code ? await tx.codePromo.findUnique({ where: { code } }) : null;
  if (!promo || !promo.actif) return { ok: false, erreur: "Ce code n'existe pas." };
  if (promo.fin && promo.fin <= new Date()) return { ok: false, erreur: "Ce code n'est plus valable." };
  if (promo.premiereReservation) {
    const chiffres = chiffresTelephone(compte.telephone);
    const deja = await tx.rendezVous.findMany({
      where: {
        statut: { not: "ANNULE" },
        // Une page de paiement abandonnée n'est pas une réservation ; avec le
        // même code, elle compte : sinon on en ouvrirait plusieurs à la fois.
        OR: [{ acompteStatut: null }, { acompteStatut: { not: "EN_ATTENTE_PAIEMENT" } }, { codePromo: code }],
        AND: {
          OR: [
            { reserveParId: compte.id },
            { client: { email: { equals: compte.email, mode: "insensitive" } } },
            ...(chiffres.length >= 9 ? [{ client: { telephone: { contains: chiffres.slice(-2) } } }] : []),
          ],
        },
      },
      select: { acompteStatut: true, reserveParId: true, client: { select: { email: true, telephone: true } } },
    });
    const siens = deja.filter(
      (r) => r.reserveParId === compte.id || r.client.email?.toLowerCase() === compte.email.toLowerCase() || chiffresTelephone(r.client.telephone) === chiffres
    );
    if (siens.length && siens.every((r) => r.acompteStatut === "EN_ATTENTE_PAIEMENT")) return { ok: false, erreur: "Ce code est déjà sur votre réservation en cours. Réglez son acompte, ou annulez-la." };
    if (siens.length) return { ok: false, erreur: "Ce code est réservé à la première réservation." };
  }
  return { ok: true, code, pourcent: promo.pourcent.toNumber() };
}
