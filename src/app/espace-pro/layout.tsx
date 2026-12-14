import { redirect } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { contextePro, entrepriseDuContexte, contratApplicable, compterNonLues } from "@/lib/espacePro";
import { PERMISSIONS_PRO, aLaPermissionPro } from "@/lib/permissions";
import { LIBELLE_STATUT_CONTRAT, joursAvantFin } from "@/lib/pro";
import NavPro from "./NavPro";
import { Pastille } from "@/components/pro/ui";

/**
 * L'enveloppe de l'Espace Pro.
 *
 * En-tête co-marqué : X Detailing et le logo de la société, côte à côte.
 * C'est l'espace du client, pas une page de plus de notre site.
 */
export default async function EspaceProLayout({ children }: { children: React.ReactNode }) {
  const ctx = await contextePro();
  // Défense en profondeur : le proxy filtre déjà, mais une page de cet
  // espace ne doit jamais s'afficher sans contexte professionnel.
  if (!ctx) redirect("/login");

  const entreprise = await entrepriseDuContexte(ctx);
  if (!entreprise) redirect("/login");

  const contrat = await contratApplicable(entreprise.id);
  const permissions = ctx.role === "DIRECTION" ? PERMISSIONS_PRO.PRO_RESPONSABLE : PERMISSIONS_PRO[ctx.role];
  const peutReserver =
    !ctx.lectureSeule && permissions.includes("reserver") && entreprise.statut === "ACTIVE" && contrat !== null;
  const nonLues = await compterNonLues(ctx.utilisateurId);
  const joursRestants = contrat ? joursAvantFin(contrat.dateFin) : null;

  return (
    <div className="flex min-h-screen flex-col">
      {ctx.lectureSeule && (
        <div className="bg-[var(--accent-2)] px-4 py-2 text-center text-xs font-medium text-white">
          Mode aperçu — vous regardez l&apos;espace de {entreprise.raisonSociale}. Aucune action n&apos;est possible.
          <a href={`/api/entreprises/${entreprise.id}/apercu?fin=1`} className="ml-2 underline">
            Quitter l&apos;aperçu
          </a>
        </div>
      )}
      {contrat?.statut === "EN_TEST" && (
        <div className="border-b border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-center text-xs text-[var(--muted)]">
          Période de test{contrat.finTest ? ` jusqu'au ${new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "Europe/Paris" }).format(contrat.finTest)}` : ""}.
          {aLaPermissionPro(ctx.role === "DIRECTION" ? "PRO_RESPONSABLE" : ctx.role, "contrat") && (
            <Link href="/espace-pro/contrat" className="ml-2 text-[var(--accent-clair)] underline">
              Passer sous contrat
            </Link>
          )}
        </div>
      )}

      <header className="border-b border-[var(--border)] bg-[var(--surface)]/60 px-4 py-3 md:px-8">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link href="/espace-pro" className="text-sm font-semibold uppercase tracking-[0.2em] text-[var(--accent-clair)]">
              X Detailing
            </Link>
            <span className="text-[var(--border)]">×</span>
            {entreprise.logoUrl ? (
              <Image
                src={entreprise.logoUrl}
                alt={entreprise.raisonSociale}
                width={96}
                height={28}
                className="h-7 w-auto object-contain"
                unoptimized
              />
            ) : (
              <span className="text-sm font-medium">{entreprise.raisonSociale}</span>
            )}
          </div>
          <div className="flex items-center gap-3 text-xs text-[var(--muted)]">
            {contrat && (
              <Pastille
                libelle={
                  joursRestants != null && joursRestants <= 60
                    ? `Contrat — fin dans ${joursRestants} j`
                    : LIBELLE_STATUT_CONTRAT[contrat.statut]
                }
                ton={joursRestants != null && joursRestants <= 30 ? "attente" : "accent"}
              />
            )}
            {nonLues > 0 && (
              <Link href="/espace-pro" className="rounded-full border border-[var(--accent)]/50 px-2 py-0.5 text-[var(--accent-clair)]">
                {nonLues} nouveau{nonLues > 1 ? "x" : ""}
              </Link>
            )}
            <span className="hidden sm:inline">{ctx.email}</span>
          </div>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 p-4 md:flex-row md:gap-8 md:p-8">
        <aside className="flex w-full flex-col gap-2 md:w-56 md:shrink-0">
          <NavPro permissions={permissions} peutReserver={peutReserver} />
        </aside>
        <main className="min-w-0 flex-1 bg-[radial-gradient(80%_50%_at_70%_0%,rgba(109,40,217,0.10),transparent_60%)]">
          {children}
        </main>
      </div>
    </div>
  );
}
