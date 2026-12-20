import { NextRequest, NextResponse } from "next/server";
import {
  SESSION_COOKIE,
  DEMO_SESSION_COOKIE,
  verifierSession,
  lirePersonaDemo,
  authDesactivee,
  type SessionPayload,
} from "@/lib/auth";
import { accueilDuRole, aLaPermission, aLaPermissionPro, permissionRequise, permissionProRequise } from "@/lib/permissions";
import { estRolePro } from "@/lib/pro";
import { sessionMobile } from "@/lib/sessionMobile";

// Permissions par rôle appliquées côté serveur (src/lib/permissions.ts) :
// un rôle non autorisé n'atteint jamais la page NI l'API — impossible de
// contourner l'interface en appelant directement un endpoint.

function estCheminPublic(pathname: string) {
  return (
    pathname.startsWith("/api/auth/") ||
    // Protégé par CRON_SECRET dans la route elle-même (appel Vercel Cron).
    pathname.startsWith("/api/cron/") ||
    // Réservation en ligne (page d'accueil publique) : contrôles dans les routes.
    pathname.startsWith("/api/reservation") ||
    // Webhook Stripe : signature vérifiée dans la route.
    pathname.startsWith("/api/stripe/") ||
    pathname.startsWith("/api/demo/") ||
    pathname.startsWith("/api/suivi/") ||
    pathname.startsWith("/suivi/") ||
    // Photos de prestation : la route décide elle-même, et elle doit pouvoir
    // le faire. Le client qui les consulte n'a pas de session — il détient le
    // jeton de suivi de SON rendez-vous, que la route compare au rendez-vous
    // demandé. Bloquer ici lui renverrait un 401 avant toute vérification.
    pathname.startsWith("/api/photos/") ||
    pathname.startsWith("/api/devis-public/") ||
    pathname.startsWith("/devis/") ||
    // Demande d'espace pro et acceptation d'une invitation : par définition,
    // celui qui les appelle n'a pas encore de compte. Les deux routes
    // vérifient elles-mêmes ce qu'elles reçoivent (SIRET, jeton à usage
    // unique et daté).
    pathname.startsWith("/api/pro-public/") ||
    // Candidature et accès d'un licencié : dossier validé, jeton vérifié dans la route.
    pathname.startsWith("/api/licence") ||
    // Formulaire de la page contact : un visiteur, sans compte. La route
    // valide ce qu'elle reçoit et plafonne le nombre de demandes.
    pathname === "/api/contact"
  );
}

function reponseNonAutorisee(request: NextRequest, pathname: string) {
  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  }
  return NextResponse.redirect(new URL("/login", request.url));
}

function reponseInterdite(request: NextRequest, pathname: string, session: SessionPayload) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
    }
    return NextResponse.redirect(new URL(accueilDuRole(session.role), request.url));
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

    if (estCheminPublic(pathname)) {
      return NextResponse.next();
    }

    let session: SessionPayload | null;

    if (authDesactivee()) {
      // Aucun persona choisi via /demo : accès complet par défaut (lien
      // public direct vers le back-office, comme demandé pour la phase de
      // développement). Dès qu'un persona est choisi, on applique les VRAIES
      // règles RBAC ci-dessous pour cette persona — la démo doit refléter le
      // comportement réel de chaque rôle, pas juste tout débloquer.
      const persona = lirePersonaDemo(request.cookies.get(DEMO_SESSION_COOKIE)?.value);
      if (!persona) {
        return NextResponse.next();
      }
      session = persona;
    } else {
      // L'application mobile s'annonce par un en-tête ; le navigateur, par
      // son cookie. Un jeton mobile glissé dans le cookie est refusé : il
      // échapperait à la relecture du compte en base.
      const autorisation = request.headers.get("authorization");
      if (autorisation) {
        session = await sessionMobile(autorisation);
      } else {
        const token = request.cookies.get(SESSION_COOKIE)?.value;
        session = token ? await verifierSession(token) : null;
        if (session?.mobile) session = null;
      }
      if (!session) {
        return reponseNonAutorisee(request, pathname);
      }
    }

    const role = session.role;

    // --- Particulier --------------------------------------------------------
    //
    // N'importe qui peut ouvrir un compte client : il n'atteint donc que son
    // propre espace, et lui seul l'atteint. Tout le reste est fermé d'un
    // bloc, sans dépendre des règles écrites plus bas.
    const espaceClient = pathname.startsWith("/api/client/");
    if (role === "CLIENT" || espaceClient) {
      return role === "CLIENT" && espaceClient ? NextResponse.next() : reponseInterdite(request, pathname, session);
    }

    // --- Espace Pro ---------------------------------------------------------
    //
    // Un compte professionnel ne voit QUE son espace : jamais le
    // back-office, jamais l'espace opérateur, jamais une API de gestion.
    // Le filtrage par société, lui, se fait dans chaque lecture à partir de
    // l'entreprise portée par la session (src/lib/espacePro.ts) — ce
    // contrôle-ci ne fait qu'interdire les chemins.
    if (estRolePro(role)) {
      const estChemiPro = pathname.startsWith("/espace-pro") || pathname.startsWith("/api/pro/");
      if (!estChemiPro) {
        return reponseInterdite(request, pathname, session);
      }
      const permissionPro = permissionProRequise(pathname);
      if (permissionPro && !aLaPermissionPro(role, permissionPro)) {
        return reponseInterdite(request, pathname, session);
      }
      return NextResponse.next();
    }

    // La direction peut ouvrir un espace pro en aperçu (lecture seule) :
    // c'est la page elle-même qui refuse toute écriture, à partir de la
    // société passée en paramètre.
    if (pathname.startsWith("/espace-pro") || pathname.startsWith("/api/pro/")) {
      if (!aLaPermission(role, "pro")) {
        return reponseInterdite(request, pathname, session);
      }
      return NextResponse.next();
    }

    // Un OWNER peut être aussi opérateur n°1 (lancement solo — Mathieu) :
    // il garde l'accès complet Direction ET son propre espace opérateur.
    const peutOperer = role === "OPERATEUR" || (!!session.operateurId && role !== "COMPTABLE");

    // API dédiée au pilotage du workflow verrouillé (GPS/photos/signature/
    // paiement) : un compte purement OPERATEUR doit pouvoir l'appeler (seul
    // moyen d'interagir avec /operateur côté client), contrairement au reste
    // de l'API back-office qui lui est fermé plus bas. L'appartenance du RDV
    // à CET opérateur est revérifiée dans la route elle-même (défense en
    // profondeur), jamais déduite du seul rôle.
    if (pathname.startsWith("/api/operateur/")) {
      if (!peutOperer) {
        return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
      }
      return NextResponse.next();
    }

    if (pathname.startsWith("/operateur")) {
      if (!peutOperer) {
        return NextResponse.redirect(new URL(accueilDuRole(role), request.url));
      }
      return NextResponse.next();
    }

    // Un compte purement opérateur n'a accès qu'à /operateur, jamais au
    // back-office ni aux API de gestion (clients, RDV, packs...).
    if (role === "OPERATEUR") {
      if (pathname.startsWith("/api/")) {
        return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
      }
      return NextResponse.redirect(new URL("/operateur", request.url));
    }

    const permission = permissionRequise(pathname);
    if (permission && !aLaPermission(role, permission)) {
      return reponseInterdite(request, pathname, session);
    }
    // Tableau de bord : réservé aux rôles qui pilotent l'activité.
    if ((pathname === "/back-office" || pathname === "/back-office/") && !aLaPermission(role, "planning")) {
      return NextResponse.redirect(new URL(accueilDuRole(role), request.url));
    }

    return NextResponse.next();
}

export const config = {
  matcher: ["/back-office/:path*", "/operateur/:path*", "/espace-pro/:path*", "/api/:path*"],
};

