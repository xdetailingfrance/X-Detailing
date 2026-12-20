import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { EnTete, Panneau, Section } from "@/components/backoffice/ui";
import { db } from "@/lib/db";
import { aLaPermission } from "@/lib/permissions";
import { obstacles } from "@/lib/reseau";
import { getSession } from "@/lib/session";
import CarteCommunes from "./CarteCommunes";
import ReglagesSecteur from "./ReglagesSecteur";

export const dynamic = "force-dynamic";

export default async function SecteurPage({ params }: { params: Promise<{ secteurId: string }> }) {
  const session = await getSession();
  if (!session || !aLaPermission(session.role, "reseau")) redirect("/back-office");
  const s = await db.secteur.findFirst({
    where: { id: (await params).secteurId, reseau: true },
    include: { communes: { orderBy: { nom: "asc" } }, licencie: { include: { operateur: true } } },
  });
  if (!s) notFound();
  const manque = obstacles(s);
  return (
    <div className="flex flex-col gap-8">
      <Link href="/back-office/reseau" className="text-sm text-[var(--muted)]">← Réseau</Link>
      <EnTete titre={s.nom} sousTitre={!s.licencie ? "Ouvert : aucun licencié pour le moment." : manque.length ? `Fermé aux réservations : ${manque.join(", ")}.` : "En service."} />
      {s.licencie && (
        <Panneau>
          <p className="text-sm">
            Confié à <Link className="text-[var(--accent-clair)]" href={`/back-office/reseau/licencies/${s.licencie.id}`}>{s.licencie.prenom} {s.licencie.nom}</Link>
          </p>
        </Panneau>
      )}
      <Section titre="Déplacement"><ReglagesSecteur id={s.id} nom={s.nom} kmOfferts={s.kmOfferts} prixKm={s.prixKm?.toNumber() ?? null} confie={Boolean(s.licencieId)} /></Section>
      <Section titre="Communes" aide="Touchez une commune pour l'ajouter ou la retirer.">
        <CarteCommunes secteurId={s.id} depart={s.communes.map((c) => ({ code: c.codeInsee, nom: c.nom }))} />
      </Section>
    </div>
  );
}
