import { NextResponse } from "next/server";
import { accepterInvitation, invitationValide } from "@/lib/entreprises";
import { DUREE_COOKIE_SECONDES, SESSION_COOKIE, signerSession } from "@/lib/auth";
import { journaliser } from "@/lib/audit";

/**
 * Ce que le lien d'invitation révèle avant d'être consommé.
 *
 * Juste de quoi afficher « Bonjour, créez votre accès pour telle société » :
 * la société et l'adresse invitée. Rien sur le contrat, rien sur les prix,
 * rien sur les autres comptes — un lien qui circule ne doit rien apprendre.
 */
export async function GET(request: Request) {
  const jeton = new URL(request.url).searchParams.get("jeton") ?? "";
  const invitation = jeton ? await invitationValide(jeton) : null;
  if (!invitation) return NextResponse.json({ error: "Invitation invalide ou expirée." }, { status: 404 });
  return NextResponse.json({
    email: invitation.email,
    role: invitation.role,
    raisonSociale: invitation.entreprise.raisonSociale,
    logoUrl: invitation.entreprise.logoUrl,
    expireLe: invitation.expireLe,
  });
}

/**
 * Création du compte et ouverture de session.
 *
 * Le mot de passe est choisi par la personne et nous ne le connaissons
 * jamais : il n'est stocké que haché. La session est ouverte dans la
 * foulée pour qu'elle n'ait pas à se reconnecter dans la seconde.
 */
export async function POST(request: Request) {
  const corps = (await request.json().catch(() => null)) as
    | { jeton?: string; motDePasse?: string; nom?: string }
    | null;

  const resultat = await accepterInvitation(
    String(corps?.jeton ?? ""),
    String(corps?.motDePasse ?? ""),
    String(corps?.nom ?? "")
  );
  if (!resultat.ok) return NextResponse.json({ error: resultat.erreur }, { status: 400 });

  await journaliser({
    acteur: { sub: resultat.valeur.id, email: resultat.valeur.email },
    action: "COMPTE_PRO_CREE",
    entite: "Utilisateur",
    entiteId: resultat.valeur.id,
    details: resultat.valeur.entrepriseId,
  });

  const token = await signerSession({
    sub: resultat.valeur.id,
    role: resultat.valeur.role,
    operateurId: null,
    email: resultat.valeur.email,
    entrepriseId: resultat.valeur.entrepriseId,
  });
  const reponse = NextResponse.json({ role: resultat.valeur.role });
  reponse.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: DUREE_COOKIE_SECONDES,
  });
  return reponse;
}
