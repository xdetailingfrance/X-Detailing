import { secteurReseauDeLAdresse } from "@/lib/reseau";
import { NextResponse } from "next/server";
import { contextePro, contratApplicable, rendezVousPro } from "@/lib/espacePro";
import { aLaPermissionPro } from "@/lib/permissions";
import { modificationLibre, penaliteAnnulation } from "@/lib/pro";
import { db, enregistrerRdv, historiserRdv, versRdv } from "@/lib/db";
import { creneauxDisponibles } from "@/lib/disponibilites";
import { dateParis, heureParis, jourParis, libelleDateHeure } from "@/lib/heure";
import { journaliser } from "@/lib/audit";

/**
 * Un rendez-vous de la société, ou 404.
 *
 * 404 et non 403 : répondre « interdit » confirmerait que l'identifiant
 * existe quelque part, ce qui est déjà une information.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await contextePro();
  if (!ctx) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  if (ctx.role !== "DIRECTION" && !aLaPermissionPro(ctx.role, "planning")) {
    return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
  }
  const { id } = await params;
  const rdv = await rendezVousPro(ctx, id);
  if (!rdv) return NextResponse.json({ error: "Introuvable" }, { status: 404 });
  return NextResponse.json(rdv);
}

/** Déplacer un rendez-vous, tant que le délai du contrat le permet. */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await contextePro();
  if (!ctx) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  if (ctx.lectureSeule) return NextResponse.json({ error: "Mode aperçu" }, { status: 403 });
  if (!aLaPermissionPro(ctx.role === "DIRECTION" ? "PRO_RESPONSABLE" : ctx.role, "reserver")) {
    return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
  }

  const { id } = await params;
  const existant = await rendezVousPro(ctx, id);
  if (!existant) return NextResponse.json({ error: "Introuvable" }, { status: 404 });

  const contrat = await contratApplicable(ctx.entrepriseId);
  if (!contrat) return NextResponse.json({ error: "Aucun contrat actif." }, { status: 403 });
  if (!modificationLibre(contrat, existant.dateHeure)) {
    return NextResponse.json(
      { error: "Le délai est passé : demandez une modification par téléphone." },
      { status: 409 }
    );
  }

  const corps = await request.json().catch(() => null);
  const jour = String(corps?.jour ?? "");
  const heure = String(corps?.heure ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(jour) || !/^\d{2}:\d{2}$/.test(heure)) {
    return NextResponse.json({ error: "Créneau invalide" }, { status: 400 });
  }

  const nouveau = dateParis(jour, heure);
  try {
    await db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`reservation:${jour}`}))`;
      const libres = await creneauxDisponibles(jour, existant.dureeMinutes, tx, {
        secteurReseauId: await secteurReseauDeLAdresse(existant.adresseId, tx),
        pro: true,
        tamponMinutes: contrat.tamponTrajetMinutes,
        delaiMinimumMinutes: contrat.delaiMinHeures * 60,
        horizonJours: contrat.horizonJours,
      });
      // Le créneau d'origine reste acceptable le même jour : il se libère
      // en même temps qu'il se reprend.
      const memeJour = jourParis(existant.dateHeure) === jour;
      if (!libres.includes(heure) && !(memeJour && heure === heureParis(existant.dateHeure))) {
        throw new Error("Ce créneau n'est plus disponible.");
      }
      const ligne = await tx.rendezVous.findUniqueOrThrow({ where: { id } });
      const rdv = versRdv(ligne);
      const ancienne = rdv.dateHeure;
      rdv.dateHeure = nouveau;
      await enregistrerRdv(rdv, tx);
      await historiserRdv(
        rdv,
        `Déplacé par ${ctx.email} — de ${libelleDateHeure(ancienne)} à ${libelleDateHeure(nouveau)}.`,
        tx
      );
    });
  } catch (erreur) {
    return NextResponse.json(
      { error: erreur instanceof Error ? erreur.message : "Déplacement impossible." },
      { status: 409 }
    );
  }

  await journaliser({
    acteur: { sub: ctx.utilisateurId, email: ctx.email },
    action: "RDV_PRO_DEPLACE",
    entite: "RendezVous",
    entiteId: id,
    details: `${libelleDateHeure(existant.dateHeure)} → ${libelleDateHeure(nouveau)}`,
  });
  return NextResponse.json({ ok: true });
}

/** Annuler, avec la pénalité éventuellement prévue au contrat. */
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await contextePro();
  if (!ctx) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  if (ctx.lectureSeule) return NextResponse.json({ error: "Mode aperçu" }, { status: 403 });
  if (!aLaPermissionPro(ctx.role === "DIRECTION" ? "PRO_RESPONSABLE" : ctx.role, "reserver")) {
    return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
  }

  const { id } = await params;
  const existant = await rendezVousPro(ctx, id);
  if (!existant) return NextResponse.json({ error: "Introuvable" }, { status: 404 });
  if (existant.statut === "TERMINE") {
    return NextResponse.json({ error: "Prestation déjà réalisée." }, { status: 409 });
  }

  const contrat = await contratApplicable(ctx.entrepriseId);
  const penalite = contrat ? penaliteAnnulation(contrat, existant.dateHeure) : 0;
  const motif = String(((await request.json().catch(() => null)) as { motif?: string } | null)?.motif ?? "").trim();

  const ligne = await db.rendezVous.findUniqueOrThrow({ where: { id } });
  const rdv = versRdv(ligne);
  rdv.statut = "ANNULE";
  await enregistrerRdv(rdv);
  await historiserRdv(
    rdv,
    `Annulé depuis l'Espace Pro par ${ctx.email}${motif ? ` — ${motif}` : ""}${
      penalite > 0 ? ` (pénalité prévue au contrat : ${penalite} %)` : ""
    }.`
  );
  await journaliser({
    acteur: { sub: ctx.utilisateurId, email: ctx.email },
    action: "RDV_PRO_ANNULE",
    entite: "RendezVous",
    entiteId: id,
    details: penalite > 0 ? `Pénalité ${penalite} %` : "Sans pénalité",
  });
  return NextResponse.json({ ok: true, penalitePourcent: penalite });
}
