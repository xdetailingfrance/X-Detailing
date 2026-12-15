import { NextResponse } from "next/server";
import { creerEntreprise } from "@/lib/entreprises";
import { chercherSiret } from "@/lib/siret";
import { emailDemandeEspacePro } from "@/lib/email";
import { journaliser } from "@/lib/audit";
import { normaliserSiret, siretValide } from "@/lib/pro";

/**
 * Demande d'ouverture d'un espace, depuis la page publique.
 *
 * La société est créée « en attente » : elle existe dans le back-office
 * avec ce que le prospect a écrit, et ne peut rien réserver tant que la
 * direction n'a pas posé son contrat. Aucun compte n'est créé ici — ce
 * serait un accès ouvert par un formulaire public.
 */
export async function POST(request: Request) {
  const corps = await request.json().catch(() => null);
  const siret = normaliserSiret(String(corps?.siret ?? ""));
  const email = String(corps?.email ?? "").trim().toLowerCase();
  const contact = String(corps?.contact ?? "").trim();
  const telephone = String(corps?.telephone ?? "").trim();

  if (!siretValide(siret)) return NextResponse.json({ error: "SIRET invalide (14 chiffres)." }, { status: 400 });
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    return NextResponse.json({ error: "Adresse e-mail invalide." }, { status: 400 });
  }
  if (contact.length < 2) return NextResponse.json({ error: "Indiquez votre nom." }, { status: 400 });
  if (telephone.length < 6) return NextResponse.json({ error: "Indiquez un téléphone." }, { status: 400 });

  // Le registre public complète ce que le prospect n'a pas à ressaisir.
  const fiche = await chercherSiret(siret);
  const raisonSociale = String(corps?.raisonSociale ?? "").trim() || fiche?.raisonSociale || "";
  if (!raisonSociale) {
    return NextResponse.json({ error: "Indiquez la raison sociale." }, { status: 400 });
  }

  const message = String(corps?.message ?? "").trim().slice(0, 1000);
  const resultat = await creerEntreprise(
    {
      siret,
      raisonSociale,
      siren: fiche?.siren ?? null,
      formeJuridique: fiche?.formeJuridique ?? null,
      codeNaf: fiche?.codeNaf ?? null,
      libelleNaf: fiche?.libelleNaf ?? null,
      adresseSiege: fiche?.adresse ?? null,
      codePostalSiege: fiche?.codePostal ?? null,
      villeSiege: fiche?.ville ?? null,
      emailFacturation: email,
      telephone,
      responsable: contact,
      demande: message || null,
      statut: "EN_ATTENTE",
    },
    "demande publique"
  );
  if (!resultat.ok) {
    // Un SIRET déjà actif n'est pas une erreur à exposer : on remercie, la
    // direction verra la demande en double. Une société retirée, elle, n'est
    // plus dans ce cas : sa fiche vient d'être rouverte juste au-dessus.
    return NextResponse.json({ ok: true, deja: true });
  }

  await journaliser({
    acteur: "client",
    action: "DEMANDE_ESPACE_PRO",
    entite: "Entreprise",
    entiteId: resultat.valeur.id,
    details: resultat.valeur.reouverte ? `${raisonSociale} — fiche rouverte` : raisonSociale,
  });
  await emailDemandeEspacePro({
    entrepriseId: resultat.valeur.id,
    raisonSociale,
    siret,
    contact,
    email,
    telephone,
    message: message || null,
    retour: resultat.valeur.reouverte,
  });
  return NextResponse.json({ ok: true }, { status: 201 });
}
