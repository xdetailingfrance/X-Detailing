import { NextResponse } from "next/server";
import { journaliser } from "@/lib/audit";
import { db } from "@/lib/db";
import { gardeDirection } from "@/lib/direction";
import { changerStatutLicencie, confierSecteur, dossierIncomplet, envoyerAcces, validerLicencie } from "@/lib/licencies";

type Params = { params: Promise<{ id: string }> };

/** Le dossier, pour l'application. L'attestation se lit sur le site. */
export async function GET(_request: Request, { params }: Params) {
  const { refus } = await gardeDirection("reseau");
  if (refus) return refus;
  const l = await db.licencie.findUnique({ where: { id: (await params).id }, include: { secteurs: { select: { id: true, nom: true } }, operateur: { include: { utilisateur: { select: { id: true } } } } } });
  if (!l) return NextResponse.json({ error: "Licencié introuvable." }, { status: 404 });
  const [note, aVenir, libres] = await Promise.all([
    db.rendezVous.aggregate({ where: { licencieId: l.id, noteClient: { not: null } }, _avg: { noteClient: true }, _count: true }),
    db.rendezVous.count({ where: { licencieId: l.id, statut: { notIn: ["TERMINE", "ANNULE"] } } }),
    db.secteur.findMany({ where: { reseau: true, licencieId: null }, select: { id: true, nom: true }, orderBy: { nom: "asc" } }),
  ]);
  return NextResponse.json({
    id: l.id, prenom: l.prenom, nom: l.nom, telephone: l.telephone, email: l.email, raisonSociale: l.raisonSociale, siret: l.siret, statutJuridique: l.statutJuridique,
    assujettiTva: l.assujettiTva, ville: l.ville, villeSouhaitee: l.villeSouhaitee, message: l.message, statut: l.statut, stripePret: l.stripePret, acces: Boolean(l.operateur?.utilisateur),
    assuranceExpireLe: l.assuranceExpireLe, manque: dossierIncomplet(l), taux: l.operateur ? Math.round(l.operateur.tauxCommission.toNumber() * 10000) / 100 : null,
    secteurs: l.secteurs, secteursLibres: libres, note: note._avg.noteClient ? Math.round(note._avg.noteClient * 10) / 10 : null, nbNotes: note._count, aVenir,
  });
}

export async function POST(request: Request, { params }: Params) {
  const { session, refus } = await gardeDirection("reseau");
  if (refus) return refus;
  const { id } = await params;
  const corps = await request.json().catch(() => null);
  const taux = Number(String(corps?.taux ?? "").replace(",", ".") || NaN);
  const action = async () => {
    switch (corps?.action) {
      case "valider":
        return validerLicencie(id, String(corps.secteurId ?? ""), taux, session);
      case "confier":
        return confierSecteur(id, String(corps.secteurId ?? ""), session);
      case "acces":
        return envoyerAcces(id);
      case "suspendre":
        return changerStatutLicencie(id, "SUSPENDU", session);
      case "reactiver":
        return changerStatutLicencie(id, "ACTIF", session);
      case "refuser":
        return changerStatutLicencie(id, "REFUSE", session);
      case "taux": {
        if (!Number.isFinite(taux) || taux < 0 || taux > 100) return { ok: false as const, erreur: "La part doit être entre 0 et 100 %." };
        const { count } = await db.operateur.updateMany({ where: { licencie: { id } }, data: { tauxCommission: Math.round(taux * 100) / 10000 } });
        if (count) await journaliser({ acteur: session, action: "LICENCIE_PART", entite: "Licencie", entiteId: id, details: { taux } });
        return count ? { ok: true as const, valeur: null } : { ok: false as const, erreur: "Validez d'abord ce licencié." };
      }
      default:
        return { ok: false as const, erreur: "Action inconnue." };
    }
  };
  const resultat = await action();
  return resultat.ok ? NextResponse.json(resultat.valeur ?? { ok: true }) : NextResponse.json({ error: resultat.erreur }, { status: 409 });
}
