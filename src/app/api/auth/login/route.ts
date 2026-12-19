import { NextResponse } from "next/server";
import { DUREE_COOKIE_SECONDES, SESSION_COOKIE, signerSession } from "@/lib/auth";
import { identifier } from "@/lib/identification";

export async function POST(request: Request) {
  const resultat = await identifier(await request.json().catch(() => null));
  if (!resultat.ok) return NextResponse.json({ error: resultat.error }, { status: resultat.status });
  const { utilisateur } = resultat;
  // Un particulier n'a pas d'espace sur le site : lui ouvrir une session le
  // ferait tourner en rond entre des pages qui lui sont fermées.
  if (utilisateur.role === "CLIENT") {
    return NextResponse.json({ error: "Votre compte client s'ouvre dans l'application X Detailing." }, { status: 403 });
  }

    const token = await signerSession({
      sub: utilisateur.id,
      role: utilisateur.role,
      operateurId: utilisateur.operateurId,
      email: utilisateur.email,
      // L'entreprise voyage dans le cookie signé : c'est elle, et elle
      // seule, qui déterminera ce que ce compte peut lire.
      entrepriseId: utilisateur.entrepriseId,
    });

    const response = NextResponse.json({ role: utilisateur.role });
    response.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: DUREE_COOKIE_SECONDES,
    });
    return response;
}

