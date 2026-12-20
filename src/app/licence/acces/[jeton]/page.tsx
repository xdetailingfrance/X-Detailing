import type { Metadata } from "next";
import LogoMarque from "@/components/accueil/LogoMarque";
import { laveurParJeton } from "@/lib/accesLaveur";
import { licencieParJeton } from "@/lib/licencies";
import ChoixMotDePasse from "./ChoixMotDePasse";

export const metadata: Metadata = { title: "Votre accès — X Detailing", robots: { index: false }, referrer: "no-referrer" };

/** Le bout du lien envoyé au licencié accepté, ou à un laveur de l'équipe. */
export default async function AccesLicencie({ params }: { params: Promise<{ jeton: string }> }) {
  const { jeton } = await params;
  const licencie = await licencieParJeton(jeton);
  const titulaire = licencie ?? (await laveurParJeton(jeton));
  return (
    <main className="flex min-h-screen items-center justify-center px-5 py-12">
      <div className="flex w-full max-w-md flex-col gap-6">
        <LogoMarque className="h-16 w-16" />
        <div className="bo-panneau flex flex-col gap-4 rounded-2xl p-6">
          {titulaire ? (
            <>
              <div>
                <h1 className="text-2xl font-semibold tracking-tight">Bienvenue, {titulaire.prenom}</h1>
                <p className="mt-1 text-sm text-[var(--muted)]">Choisissez le mot de passe de votre accès, à l&apos;adresse {titulaire.email}.</p>
              </div>
              <ChoixMotDePasse jeton={jeton} licencie={Boolean(licencie)} />
            </>
          ) : (
            <>
              <h1 className="text-xl font-semibold">Ce lien n&apos;est plus valable</h1>
              <p className="text-sm leading-relaxed text-[var(--muted)]">Il vaut sept jours et ne sert qu&apos;une fois. Demandez-en un nouveau à X Detailing.</p>
            </>
          )}
        </div>
      </div>
    </main>
  );
}
