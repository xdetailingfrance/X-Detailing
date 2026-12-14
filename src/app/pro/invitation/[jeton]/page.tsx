import Link from "next/link";
import LogoMarque from "@/components/accueil/LogoMarque";
import { invitationValide } from "@/lib/entreprises";
import { LIBELLE_ROLE } from "@/lib/permissions";
import { formatParis } from "@/lib/heure";
import CreationCompte from "./CreationCompte";

/**
 * Le bout du lien d'invitation.
 *
 * Elle n'affiche que la société et l'adresse invitée. Un lien qui circule
 * ne doit rien apprendre d'autre — ni le contrat, ni les prix, ni qui
 * d'autre a un accès.
 */
export default async function PageInvitation({ params }: { params: Promise<{ jeton: string }> }) {
  const { jeton } = await params;
  const invitation = await invitationValide(jeton);

  return (
    <main className="flex min-h-screen items-center justify-center bg-[radial-gradient(90%_60%_at_50%_0%,rgba(109,40,217,0.18),transparent_65%)] px-5 py-12">
      <div className="flex w-full max-w-md flex-col gap-6">
        <LogoMarque />
        {!invitation ? (
          <div className="bo-panneau rounded-2xl p-6">
            <h1 className="text-xl font-semibold">Ce lien n&apos;est plus valable</h1>
            <p className="mt-2 text-sm leading-relaxed text-[var(--muted)]">
              Une invitation vaut sept jours et ne sert qu&apos;une fois. Demandez-en une nouvelle au responsable de
              votre société, ou écrivez-nous.
            </p>
            <Link href="/pro" className="mt-4 inline-block text-sm text-[var(--accent-clair)]">
              Retour à la page professionnels
            </Link>
          </div>
        ) : (
          <div className="bo-panneau flex flex-col gap-4 rounded-2xl p-6">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--accent-clair)]">
                Espace Pro
              </p>
              <h1 className="mt-2 text-2xl font-semibold tracking-tight">{invitation.entreprise.raisonSociale}</h1>
              <p className="mt-1 text-sm text-[var(--muted)]">
                Vous êtes invité comme {LIBELLE_ROLE[invitation.role].toLowerCase()}, à l&apos;adresse{" "}
                {invitation.email}.
              </p>
            </div>
            <CreationCompte jeton={jeton} />
            <p className="text-xs text-[var(--muted)]">
              Ce lien expire le {formatParis(invitation.expireLe, { dateStyle: "long", timeStyle: "short" })} et ne
              fonctionne qu&apos;une fois.
            </p>
          </div>
        )}
      </div>
    </main>
  );
}
