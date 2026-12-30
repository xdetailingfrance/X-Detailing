import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { aLaPermission } from "@/lib/permissions";
import { journaliser } from "@/lib/audit";
import { appliquerATouteLaSemaine, enregistrerJour, lireGrille } from "@/lib/grilleCreneaux";

/**
 * Les heures de départ proposées à la réservation.
 *
 * Elles décident de ce que le site vend : seule la direction y touche.
 * Deux écritures possibles — un jour, ou les sept d'un coup, parce que
 * « désormais c'est 9h30 et 14h30 » se dit une fois, pas sept.
 */
export async function GET() {
  const session = await getSession();
  if (!session || !aLaPermission(session.role, "planning")) {
    return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
  }
  return NextResponse.json({ grille: await lireGrille() });
}

export async function PUT(request: Request) {
  const session = await getSession();
  if (!session || !aLaPermission(session.role, "operateurs")) {
    return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
  }
  const corps = await request.json().catch(() => null);
  if (!corps) return NextResponse.json({ error: "Requête invalide" }, { status: 400 });

  const resultat = corps.touteLaSemaine
    ? await appliquerATouteLaSemaine(corps.heures)
    : await enregistrerJour(Number(corps.jourSemaine), corps.heures);
  if (!resultat.ok) return NextResponse.json({ error: resultat.erreur }, { status: 400 });

  await journaliser({
    acteur: session,
    action: "GRILLE_CRENEAUX_MODIFIEE",
    entite: "CreneauHoraire",
    entiteId: corps.touteLaSemaine ? "semaine" : String(corps.jourSemaine),
    details: `${resultat.valeur.heures.join(", ") || "fermé"}${
      resultat.valeur.plagesProEffacees > 0
        ? ` — ${resultat.valeur.plagesProEffacees} plage(s) pro devenue(s) sans objet, effacée(s)`
        : ""
    }`,
  });
  return NextResponse.json({ ...resultat.valeur, grille: await lireGrille() });
}
