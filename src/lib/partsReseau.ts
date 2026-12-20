/**
 * L'argent du réseau : chiffres par secteur et par mois, et la facture
 * mensuelle de X Detailing à chaque licencié.
 */
import { bornesMois, libelleMois } from "@/lib/comptabilite";
import { journaliser } from "@/lib/audit";
import { db } from "@/lib/db";
import { emailFactureReseau } from "@/lib/email";
import { emetteurLicencie } from "@/lib/emetteur";
import { jourParis } from "@/lib/heure";
import { notifier } from "@/lib/notificationsPro";
import { sansBloquer } from "@/lib/notificationsRdv";
import { obstacles } from "@/lib/reseau";
import { attribuerNumero } from "@/lib/workflow";

const arrondi = (n: number) => Math.round(n * 100) / 100;

/* ── Chiffres par secteur ───────────────────────────────────────────── */

type Ligne = { secteurId: string | null; lavages: number; ca: number; panierMoyen: number | null; acceptation: number | null; note: number | null; attente: number; part: number };

/**
 * Un secteur du réseau par ligne, et une seule pour X Detailing : le chiffre
 * d'affaires de la maison et les parts du réseau ne s'additionnent jamais.
 */
export async function chiffresReseau(mois: string) {
  const { debut, fin } = bornesMois(mois);
  const [secteurs, rdvs, alertes, attente] = await Promise.all([
    db.secteur.findMany({ where: { reseau: true }, orderBy: { nom: "asc" }, include: { communes: { orderBy: { nom: "asc" } }, licencie: { include: { operateur: true } } } }),
    db.rendezVous.findMany({ where: { statut: "TERMINE", dateHeure: { gte: debut, lt: fin } }, select: { secteurId: true, licencieId: true, entrepriseId: true, prixTotal: true, commissionMontant: true, noteClient: true, secteur: { select: { reseau: true } } } }),
    db.alerteLavage.findMany({ where: { createdAt: { gte: debut, lt: fin } }, select: { refus: true, rendezVous: { select: { secteurId: true, operateurId: true, statut: true, reponseAvant: true, updatedAt: true, secteur: { select: { reseau: true } } } } } }),
    db.inscriptionAttente.findMany({ select: { codePostal: true } }),
  ]);
  const ligne = (secteurId: string | null, codes: Set<string> | null): Ligne => {
    const dedans = (r: { secteurId: string | null; secteur: { reseau: boolean } | null }) => (secteurId ? r.secteurId === secteurId : !r.secteur?.reseau);
    const faits = rdvs.filter((r) => dedans(r) && (secteurId || !r.licencieId));
    const notes = faits.flatMap((r) => (r.noteClient ? [r.noteClient] : []));
    const reponses = alertes.filter((a) => dedans(a.rendezVous)).flatMap(({ refus, rendezVous: r }) => {
      if (r.operateurId) return [1];
      // Sans réponse à temps, ou refusée : les deux comptent contre lui. Une
      // demande annulée par le client avant réponse ne compte pas.
      return refus.length || (r.statut === "ANNULE" && r.reponseAvant && r.reponseAvant <= r.updatedAt) ? [0] : [];
    });
    const ca = arrondi(faits.reduce((s, r) => s + r.prixTotal.toNumber(), 0));
    const moyenne = (l: number[]) => l.reduce((s, n) => s + n, 0) / l.length;
    return {
      secteurId,
      lavages: faits.length,
      ca,
      panierMoyen: faits.length ? arrondi(ca / faits.length) : null,
      acceptation: reponses.length ? Math.round(moyenne(reponses) * 100) : null,
      note: notes.length ? Math.round(moyenne(notes) * 10) / 10 : null,
      attente: codes ? attente.filter((a) => codes.has(a.codePostal)).length : 0,
      part: secteurId ? arrondi(faits.reduce((s, r) => s + (r.entrepriseId ? 0 : (r.commissionMontant?.toNumber() ?? 0)), 0)) : 0,
    };
  };
  const lignes = secteurs.map((s) => ({
    ...ligne(s.id, new Set(s.communes.flatMap((c) => c.codesPostaux))),
    nom: s.nom,
    communes: s.communes.map((c) => c.nom),
    kmOfferts: s.kmOfferts,
    prixKm: s.prixKm?.toNumber() ?? null,
    licencie: s.licencie && { id: s.licencie.id, nom: `${s.licencie.prenom} ${s.licencie.nom}`, statut: s.licencie.statut },
    obstacles: obstacles(s),
    etat: s.licencie ? (obstacles(s).length ? ("A_FINIR" as const) : ("EN_SERVICE" as const)) : ("OUVERT" as const),
  }));
  return { mois, maison: ligne(null, null), secteurs: lignes, partsReseau: arrondi(lignes.reduce((s, l) => s + l.part, 0)) };
}

/** Les parts du réseau sur une période, à côté du chiffre d'affaires maison. */
export async function partsEntre(debut: Date, fin: Date) {
  const { _sum, _count } = await db.rendezVous.aggregate({
    where: { licencieId: { not: null }, entrepriseId: null, statut: "TERMINE", dateHeure: { gte: debut, lt: fin } },
    _sum: { commissionMontant: true, prixTotal: true },
    _count: true,
  });
  return { parts: _sum.commissionMontant?.toNumber() ?? 0, caLicencies: _sum.prixTotal?.toNumber() ?? 0, lavages: _count };
}

/* ── Facture mensuelle ──────────────────────────────────────────────── */

export type LigneReseau = { rdvId: string; date: string; facture: string; ville: string; total: number; taux: number; part: number; dejaRegle: number };

/** La part due sur un lavage, et ce qui en est déjà réglé. */
function partDuLavage(r: { prixTotal: number; commission: number; partPrelevee: number; acompte: number; acomptePaye: boolean; versLicencie: boolean }) {
  // Acompte encaissé par X Detailing elle-même (devis, lavage réaffecté) :
  // il vient en déduction de la part.
  const chezXD = r.acomptePaye && !r.versLicencie ? r.acompte : 0;
  return { part: r.commission, dejaRegle: arrondi(r.partPrelevee + chezXD) };
}

async function lavagesAFacturer(licencieId: string, avant: Date) {
  const rdvs = await db.rendezVous.findMany({
    where: { licencieId, entrepriseId: null, statut: "TERMINE", factureReseauId: null, dateHeure: { lt: avant } },
    include: { adresse: { select: { ville: true } } },
    orderBy: { dateHeure: "asc" },
  });
  return rdvs.map((r): LigneReseau => ({
    rdvId: r.id,
    date: jourParis(r.dateHeure),
    facture: r.numeroFacture ?? "",
    ville: r.adresse.ville,
    total: r.prixTotal.toNumber(),
    taux: r.tauxCommission?.toNumber() ?? 0,
    ...partDuLavage({ prixTotal: r.prixTotal.toNumber(), commission: r.commissionMontant?.toNumber() ?? 0, partPrelevee: r.partPrelevee.toNumber(), acompte: r.acompte.toNumber(), acomptePaye: r.acompteStatut === "PAYE", versLicencie: r.stripeDestination !== null }),
  }));
}

/**
 * Établit les factures des mois clos. Sans danger à répéter : une par
 * licencié et par mois, et un lavage ne figure que sur une seule. Un lavage
 * clôturé en retard part sur la suivante.
 */
export async function facturerLicencies(maintenant = new Date()) {
  const ceMois = jourParis(maintenant).slice(0, 7);
  const { debut } = bornesMois(ceMois);
  const mois = jourParis(new Date(debut.getTime() - 12 * 3600000)).slice(0, 7);
  const faites: string[] = [];
  for (const l of await db.licencie.findMany({ where: { operateurId: { not: null } }, include: { operateur: { include: { utilisateur: true } } } })) {
    await sansBloquer(async () => {
      if (await db.factureReseau.findUnique({ where: { licencieId_mois: { licencieId: l.id, mois } } })) return;
      const lignes = await lavagesAFacturer(l.id, debut);
      if (lignes.length === 0) return;
      const totalTtc = arrondi(lignes.reduce((s, x) => s + x.part, 0));
      const dejaPreleve = arrondi(lignes.reduce((s, x) => s + x.dejaRegle, 0));
      const { raisonSociale, lignes: identite } = emetteurLicencie(l);
      const f = await db.$transaction(async (tx) => {
        const facture = await tx.factureReseau.create({
          data: { numero: await attribuerNumero(tx, "RESEAU", maintenant), licencieId: l.id, mois, destinataire: { raisonSociale, lignes: identite }, lignes, totalTtc, dejaPreleve },
        });
        const { count } = await tx.rendezVous.updateMany({ where: { id: { in: lignes.map((x) => x.rdvId) }, factureReseauId: null }, data: { factureReseauId: facture.id } });
        if (count !== lignes.length) throw new Error("Lavage déjà facturé");
        return facture;
      });
      faites.push(f.numero);
      await journaliser({ acteur: "systeme", action: "FACTURE_RESEAU", entite: "FactureReseau", entiteId: f.id, details: { numero: f.numero, mois, totalTtc } });
      const compte = l.operateur?.utilisateur;
      if (compte) await notifier([compte.id], { type: "FACTURE_RESEAU", titre: `Votre relevé de ${libelleMois(mois)} est prêt`, corps: "Il détaille la part X Detailing sur vos lavages du mois.", lien: "/operateur/licence" });
      await emailFactureReseau({ destinataire: l.email, factureId: f.id, numero: f.numero, mois: libelleMois(mois), totalTtc, reste: arrondi(totalTtc - dejaPreleve) });
    });
  }
  return faites;
}

/** Ce que voit le licencié : son mois, sa part, celle de X Detailing. Sans les sociétés, que X Detailing facture. */
export async function moisDuLicencie(licencieId: string, maintenant = new Date()) {
  const mois = jourParis(maintenant).slice(0, 7);
  const { debut, fin } = bornesMois(mois);
  const rdvs = await db.rendezVous.findMany({ where: { licencieId, entrepriseId: null, statut: "TERMINE", dateHeure: { gte: debut, lt: fin } }, select: { prixTotal: true, commissionMontant: true, noteClient: true } });
  const ca = arrondi(rdvs.reduce((s, r) => s + r.prixTotal.toNumber(), 0));
  const part = arrondi(rdvs.reduce((s, r) => s + (r.commissionMontant?.toNumber() ?? 0), 0));
  const notes = rdvs.flatMap((r) => (r.noteClient ? [r.noteClient] : []));
  return { libelle: libelleMois(mois), lavages: rdvs.length, ca, part, pourMoi: arrondi(ca - part), note: notes.length ? Math.round((notes.reduce((s, n) => s + n, 0) / notes.length) * 10) / 10 : null };
}
