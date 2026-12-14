import { NextResponse } from "next/server";
import { lirePhoto } from "@/lib/photos";
import { trouverRendezVous } from "@/lib/rendezVous";
import { getSession } from "@/lib/session";
import { rendezVousParToken } from "@/lib/workflow";
import { estRolePro } from "@/lib/pro";

/**
 * Service d'une photo de prestation.
 *
 * Le stockage est privé : rien n'est accessible par une URL devinable.
 * Quatre accès seulement — le client qui détient le jeton de suivi de SON
 * rendez-vous, l'opérateur à qui il est affecté, l'encadrement, et la
 * société professionnelle dont c'est le véhicule. Un commercial ou un
 * comptable n'a rien à faire dans les photos du véhicule d'un client.
 *
 * L'accès professionnel passe par la session, pas par l'URL : c'est le
 * rendez-vous qui doit porter l'entreprise du demandeur, et non l'inverse.
 *
 * Le jeton est comparé à celui du rendez-vous demandé, jamais utilisé seul :
 * sans cela, un jeton valide donnerait accès aux photos de n'importe quel
 * autre rendez-vous.
 */
const ROLES_AUTORISES = ["OWNER", "RESPONSABLE"];

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string; etape: string; cle: string }> },
) {
  const { id, etape, cle } = await params;
  if (etape !== "avant" && etape !== "apres") return new NextResponse(null, { status: 404 });
  // La clé est un identifiant de fichier : on la borne pour qu'elle ne
  // puisse pas sortir du dossier du rendez-vous.
  if (!/^[A-Za-z0-9_-]{1,40}$/.test(cle)) return new NextResponse(null, { status: 404 });

  const rdv = await trouverRendezVous(id);
  if (!rdv) return new NextResponse(null, { status: 404 });

  const token = new URL(request.url).searchParams.get("token");
  let autorise = false;

  if (token) {
    const parToken = await rendezVousParToken(token);
    autorise = parToken?.id === rdv.id;
  }
  if (!autorise) {
    const session = await getSession();
    autorise = Boolean(
      session &&
        ((session.operateurId && session.operateurId === rdv.operateurId) ||
          ROLES_AUTORISES.includes(session.role) ||
          // La société voit les photos de SES véhicules, et d'aucun autre :
          // l'entreprise comparée est celle du cookie signé.
          (estRolePro(session.role) &&
            session.entrepriseId &&
            rdv.entrepriseId === session.entrepriseId)),
    );
  }
  if (!autorise) return new NextResponse(null, { status: 403 });

  const photos = etape === "avant" ? rdv.photosAvant : rdv.photosApres;
  const photo = photos.find((p) => p.cle.toLowerCase() === cle.toLowerCase());
  if (!photo?.chemin) return new NextResponse(null, { status: 404 });

  const fichier = await lirePhoto(photo.chemin);
  if (!fichier?.stream) return new NextResponse(null, { status: 404 });

  return new NextResponse(fichier.stream, {
    headers: {
      "Content-Type": fichier.blob.contentType ?? "image/jpeg",
      // Privée et jamais mise en cache par un intermédiaire : l'autorisation
      // dépend de l'appelant, pas de l'URL.
      "Cache-Control": "private, max-age=3600",
    },
  });
}
