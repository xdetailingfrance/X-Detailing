import { db, sansDecimal, type Tx } from "@/lib/db";
import { attribuerNumero, attribuerNumeroLicencie } from "@/lib/workflow";
import { historiserRdv } from "@/lib/db";
import type { RendezVous } from "@/lib/types";

/**
 * Avoirs : l'annulation d'une facture déjà émise.
 *
 * Une facture remise à un client ne se supprime pas et ne se réécrit pas.
 * Si la prestation est annulée après coup, ou si une partie n'est pas due,
 * le droit impose d'émettre un avoir — un document distinct, numéroté dans
 * sa propre séquence continue, qui référence la facture qu'il annule.
 *
 * Sans lui, annuler un rendez-vous facturé laissait la facture en
 * circulation et le montant au chiffre d'affaires, sans aucune trace de la
 * contrepassation.
 */

export type ResultatAvoir =
  | { ok: true; numero: string; montant: number }
  | { ok: false; error: string };

/** Somme déjà contrepassée sur ce rendez-vous. */
export async function totalAvoirs(rendezVousId: string, tx: Tx = db): Promise<number> {
  const lignes = await tx.avoir.findMany({ where: { rendezVousId }, select: { montant: true } });
  return Math.round(lignes.reduce((t, a) => t + a.montant.toNumber(), 0) * 100) / 100;
}

/**
 * Émet un avoir sur la facture d'un rendez-vous.
 *
 * Le cumul des avoirs ne peut pas dépasser le montant facturé : rendre plus
 * que ce qui a été facturé ne s'explique pas devant un contrôle.
 */
export async function etablirAvoir(
  rdv: RendezVous,
  montant: number,
  motif: string,
  emisPar: string | null,
  tx: Tx = db
): Promise<ResultatAvoir> {
  if (!rdv.numeroFacture) {
    return { ok: false, error: "Ce rendez-vous n'a pas de facture à annuler." };
  }
  const valeur = Math.round(Number(montant) * 100) / 100;
  if (!Number.isFinite(valeur) || valeur <= 0) return { ok: false, error: "Montant invalide." };

  const libelle = motif.trim().slice(0, 200);
  if (libelle.length < 3) return { ok: false, error: "Indiquez le motif de l'avoir." };

  const deja = await totalAvoirs(rdv.id, tx);
  const restant = Math.round((rdv.prixTotal - deja) * 100) / 100;
  if (valeur > restant) {
    return {
      ok: false,
      error:
        restant <= 0
          ? "Cette facture est déjà entièrement annulée."
          : `Le montant dépasse ce qui reste à annuler (${restant} €).`,
    };
  }

  // L'avoir sort de la même suite que la facture qu'il annule.
  const licencie = rdv.emetteur && rdv.licencieId ? await tx.licencie.findUnique({ where: { id: rdv.licencieId }, select: { numero: true } }) : null;
  const numero = licencie ? await attribuerNumeroLicencie(tx, licencie.numero, true) : await attribuerNumero(tx, "AVOIR");
  await tx.avoir.create({
    data: {
      numero,
      rendezVousId: rdv.id,
      // Copié, non référencé : il doit rester lisible même si le dossier
      // évolue ensuite.
      numeroFacture: rdv.numeroFacture,
      montant: valeur,
      motif: libelle,
      emisPar,
    },
  });
  await historiserRdv(rdv, `Avoir ${numero} de ${valeur} € émis sur la facture ${rdv.numeroFacture} (${libelle}).`, tx);
  return { ok: true, numero, montant: valeur };
}

/**
 * Contrepasse ce qui reste dû sur la facture, à l'annulation d'un
 * rendez-vous.
 *
 * Vit ici plutôt que dans la route : `cookies()` exige un contexte de
 * requête, donc une route authentifiée n'est pas exerçable par les tests,
 * et une règle comptable doit être couverte.
 *
 * Renvoie null quand il n'y a rien à contrepasser — pas de facture, ou
 * déjà entièrement annulée.
 */
export async function contrepasserFacture(
  rdv: RendezVous,
  motif: string,
  emisPar: string | null,
  tx: Tx = db
): Promise<ResultatAvoir | null> {
  if (!rdv.numeroFacture) return null;
  const restant = Math.round((rdv.prixTotal - (await totalAvoirs(rdv.id, tx))) * 100) / 100;
  if (restant <= 0) return null;
  return etablirAvoir(rdv, restant, motif.trim() || "Rendez-vous annulé", emisPar, tx);
}

/** Avoirs d'un rendez-vous, du plus récent au plus ancien. */
export async function avoirsDuRendezVous(rendezVousId: string) {
  return sansDecimal(
    await db.avoir.findMany({ where: { rendezVousId }, orderBy: { createdAt: "desc" } })
  );
}

/** Registre complet des avoirs, pour la page Facturation. */
export async function listerAvoirs(limite = 200) {
  return sansDecimal(
    await db.avoir.findMany({
      orderBy: { createdAt: "desc" },
      take: limite,
      include: { rendezVous: { select: { client: { select: { prenom: true, nom: true } } } } },
    })
  );
}
