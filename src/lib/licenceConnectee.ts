import { connectActif, relireCompte } from "@/lib/connect";
import { db } from "@/lib/db";
import { moisDuLicencie } from "@/lib/partsReseau";
import { obstacles } from "@/lib/reseau";
import { getSession } from "@/lib/session";

/** Le licencié derrière la session ; null pour un laveur de l'équipe. */
export async function licencieConnecte() {
  const session = await getSession();
  return session?.operateurId ? db.licencie.findUnique({ where: { operateurId: session.operateurId } }) : null;
}

/** « Ma licence » : secteur, compte Stripe, mois en cours, relevés. */
export async function maLicence() {
  const l = await licencieConnecte();
  if (!l) return null;
  // Au retour de Stripe, l'écran doit le savoir sans attendre la nuit.
  if (l.stripeCompteId && !l.stripePret) await relireCompte(l.id);
  const [frais, mois] = await Promise.all([
    db.licencie.findUniqueOrThrow({
      where: { id: l.id },
      include: { operateur: true, secteurs: { include: { communes: { select: { nom: true } }, licencie: { include: { operateur: true } } } }, factures: { orderBy: { mois: "desc" }, take: 24 } },
    }),
    moisDuLicencie(l.id),
  ]);
  return {
    raisonSociale: frais.raisonSociale,
    siret: frais.siret,
    statut: frais.statut,
    assuranceExpireLe: frais.assuranceExpireLe,
    taux: frais.operateur ? Math.round(frais.operateur.tauxCommission.toNumber() * 10000) / 100 : 0,
    stripe: frais.stripePret ? ("PRET" as const) : !connectActif() ? ("INDISPONIBLE" as const) : frais.stripeCompteId ? ("A_TERMINER" as const) : ("A_FAIRE" as const),
    secteurs: frais.secteurs.map((s) => ({ id: s.id, nom: s.nom, communes: s.communes.length, enService: obstacles(s).length === 0 })),
    mois,
    factures: frais.factures.map((f) => ({ id: f.id, numero: f.numero, mois: f.mois, totalTtc: f.totalTtc.toNumber(), reste: Math.round((f.totalTtc.toNumber() - f.dejaPreleve.toNumber()) * 100) / 100 })),
  };
}
export type MaLicence = NonNullable<Awaited<ReturnType<typeof maLicence>>>;
