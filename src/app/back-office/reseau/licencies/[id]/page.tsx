import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { EnTete, Panneau, Section } from "@/components/backoffice/ui";
import { libelleMois } from "@/lib/comptabilite";
import { db } from "@/lib/db";
import { formatParis } from "@/lib/heure";
import { dossierIncomplet } from "@/lib/licencies";
import { aLaPermission } from "@/lib/permissions";
import { getSession } from "@/lib/session";
import ActionsLicencie from "./ActionsLicencie";

export const dynamic = "force-dynamic";
const ETATS = { EN_ATTENTE: "Dossier à valider", ACTIF: "Actif", SUSPENDU: "Suspendu", REFUSE: "Refusé" } as const;
const euros = (n: number) => n.toLocaleString("fr-FR", { style: "currency", currency: "EUR" });

export default async function LicenciePage({ params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session || !aLaPermission(session.role, "reseau")) redirect("/back-office");
  const l = await db.licencie.findUnique({
    where: { id: (await params).id },
    include: { secteurs: true, factures: { orderBy: { mois: "desc" } }, operateur: { include: { utilisateur: { select: { id: true } } } } },
  });
  if (!l) notFound();
  const [libres, lavages, note] = await Promise.all([
    db.secteur.findMany({ where: { reseau: true, licencieId: null }, select: { id: true, nom: true }, orderBy: { nom: "asc" } }),
    db.rendezVous.findMany({ where: { licencieId: l.id, statut: { not: "ANNULE" } }, orderBy: { dateHeure: "desc" }, take: 20, include: { adresse: { select: { ville: true } }, pack: { select: { nom: true } } } }),
    db.rendezVous.aggregate({ where: { licencieId: l.id, noteClient: { not: null } }, _avg: { noteClient: true }, _count: true }),
  ]);
  const jour = (d: Date | null) => (d ? formatParis(d, { dateStyle: "long" }) : "—");
  const infos: [string, string][] = [
    ["Entreprise", `${l.raisonSociale}, ${l.statutJuridique === "SOCIETE" ? "société" : "auto-entrepreneur"}`],
    ["SIRET", l.siret],
    ["TVA", l.assujettiTva ? (l.numeroTva ?? "assujetti") : "non assujetti"],
    ["Adresse", `${l.adresse}, ${l.codePostal} ${l.ville}`],
    ["Né(e) le", jour(l.dateNaissance)],
    ["Téléphone", l.telephone],
    ["E-mail", l.email],
    ["Secteur souhaité", l.villeSouhaitee ?? "—"],
    ["Secteur confié", l.secteurs.map((s) => s.nom).join(", ") || "aucun"],
    ["Compte Stripe", l.stripePret ? "prêt" : l.stripeCompteId ? "inscription en cours" : "pas encore connecté"],
    ["Accès", l.operateur?.utilisateur ? "créé" : l.operateurId ? "lien envoyé, pas encore utilisé" : "—"],
    ["Note des clients", note._avg.noteClient ? `${note._avg.noteClient.toFixed(1).replace(".", ",")} / 5 (${note._count})` : "aucune"],
  ];
  return (
    <div className="flex max-w-4xl flex-col gap-8">
      <Link href="/back-office/reseau" className="text-sm text-[var(--muted)]">← Réseau</Link>
      <EnTete titre={`${l.prenom} ${l.nom}`} sousTitre={ETATS[l.statut]} />
      <Panneau>
        <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
          {infos.map(([nom, valeur]) => (
            <div key={nom}><dt className="text-xs text-[var(--muted)]">{nom}</dt><dd className="break-words">{valeur}</dd></div>
          ))}
        </dl>
        {l.message && <p className="mt-4 whitespace-pre-line border-t border-[var(--border)] pt-4 text-sm">{l.message}</p>}
      </Panneau>

      <ActionsLicencie
        id={l.id}
        statut={l.statut}
        manque={dossierIncomplet(l)}
        attestation={l.assuranceChemin ? `valable jusqu'au ${jour(l.assuranceExpireLe)}` : null}
        taux={l.operateur ? Math.round(l.operateur.tauxCommission.toNumber() * 10000) / 100 : null}
        acces={Boolean(l.operateur?.utilisateur)}
        sansSecteur={l.secteurs.length === 0}
        secteurs={libres}
      />

      {l.factures.length > 0 && (
        <Section titre="Factures mensuelles">
          {l.factures.map((f) => (
            <a key={f.id} href={`/api/reseau/factures/${f.id}`} target="_blank" className="flex justify-between gap-3 rounded-lg border border-[var(--border)] px-4 py-3 text-sm">
              <span>{libelleMois(f.mois)} · {f.numero}</span><span className="tabular-nums">{euros(f.totalTtc.toNumber())}</span>
            </a>
          ))}
        </Section>
      )}
      {lavages.length > 0 && (
        <Section titre="Derniers lavages" aide="Photos avant et après dans chaque dossier.">
          {lavages.map((r) => (
            <Link key={r.id} href={`/back-office/rendez-vous/${r.id}`} className="flex flex-wrap justify-between gap-3 rounded-lg border border-[var(--border)] px-4 py-3 text-sm">
              <span>{formatParis(r.dateHeure, { dateStyle: "medium", timeStyle: "short" })} · {r.pack.nom} · {r.adresse.ville}</span>
              <span>{r.noteClient ? `${r.noteClient} / 5` : "pas de note"}</span>
            </Link>
          ))}
        </Section>
      )}
    </div>
  );
}
