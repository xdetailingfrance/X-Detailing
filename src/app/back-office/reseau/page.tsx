import Link from "next/link";
import { redirect } from "next/navigation";
import { EnTete, Panneau, Section, Stat } from "@/components/backoffice/ui";
import { libelleMois } from "@/lib/comptabilite";
import { db } from "@/lib/db";
import { jourParis } from "@/lib/heure";
import { chiffresReseau } from "@/lib/partsReseau";
import { aLaPermission } from "@/lib/permissions";
import { getSession } from "@/lib/session";
import NouveauSecteur from "./NouveauSecteur";

export const dynamic = "force-dynamic";

const euros = (n: number) => n.toLocaleString("fr-FR", { style: "currency", currency: "EUR" });
const ETATS = { EN_ATTENTE: "À valider", ACTIF: "Actif", SUSPENDU: "Suspendu", REFUSE: "Refusé" } as const;
const SECTEUR = { OUVERT: "Ouvert", A_FINIR: "À finir", EN_SERVICE: "En service" } as const;

export default async function ReseauPage({ searchParams }: { searchParams: Promise<{ mois?: string }> }) {
  const session = await getSession();
  if (!session || !aLaPermission(session.role, "reseau")) redirect("/back-office");
  const ceMois = jourParis(new Date()).slice(0, 7);
  const demande = (await searchParams).mois ?? "";
  const mois = /^\d{4}-(0[1-9]|1[0-2])$/.test(demande) ? demande : ceMois;
  const [chiffres, licencies, factures] = await Promise.all([
    chiffresReseau(mois),
    db.licencie.findMany({ orderBy: { createdAt: "desc" }, include: { secteurs: { select: { nom: true } } } }),
    db.factureReseau.findMany({ orderBy: { createdAt: "desc" }, take: 30, include: { licencie: { select: { raisonSociale: true } } } }),
  ]);
  const [a, m] = mois.split("-").map(Number);
  const voisin = (n: number) => new Date(Date.UTC(a, m - 1 + n, 1)).toISOString().slice(0, 7);
  const lignes = [{ ...chiffres.maison, nom: "X Detailing", etat: null, licencie: null, communes: [] as string[], obstacles: [] as string[] }, ...chiffres.secteurs];

  return (
    <div className="flex flex-col gap-8">
      <EnTete
        titre="Réseau"
        sousTitre={<span className="first-letter:uppercase">{libelleMois(mois)}</span>}
        actions={
          <div className="flex gap-2">
            <Link className="bo-bouton" href={`/back-office/reseau?mois=${voisin(-1)}`}>Mois précédent</Link>
            {mois < ceMois && <Link className="bo-bouton" href={`/back-office/reseau?mois=${voisin(1)}`}>Mois suivant</Link>}
          </div>
        }
      />
      <div className="grid gap-3 sm:grid-cols-2">
        <Stat titre="CA lavages X Detailing" valeur={euros(chiffres.maison.ca)} detail={`${chiffres.maison.lavages} lavages de l'équipe`} />
        <Stat titre="Parts du réseau" valeur={euros(chiffres.partsReseau)} detail="Ce que les licenciés vous doivent, TTC" ton="accent" />
      </div>

      <Section titre="Par secteur">
        <div className="overflow-x-auto rounded-lg border border-[var(--border)]">
          <table className="w-full min-w-[700px] text-sm">
            <thead className="bg-[var(--surface)] text-left text-[var(--muted)]">
              <tr>{["Secteur", "Lavages", "CA", "Panier moyen", "Acceptation", "Note", "En attente", "Part XD"].map((t) => <th key={t} className="px-3 py-2 font-medium">{t}</th>)}</tr>
            </thead>
            <tbody>
              {lignes.map((l) => (
                <tr key={l.secteurId ?? "xd"} className="border-t border-[var(--border)] align-top tabular-nums">
                  <td className="px-3 py-3">
                    {l.secteurId ? <Link className="font-medium text-[var(--accent-clair)]" href={`/back-office/reseau/${l.secteurId}`}>{l.nom}</Link> : <span className="font-medium">{l.nom}</span>}
                    {l.etat && (
                      <p className="mt-0.5 text-xs text-[var(--muted)]">
                        {SECTEUR[l.etat]}{l.licencie && ` · ${l.licencie.nom}`} · {l.communes.length} commune{l.communes.length > 1 ? "s" : ""}
                      </p>
                    )}
                    {l.etat === "A_FINIR" && <p className="mt-0.5 text-xs text-[var(--warning)]">{l.obstacles.join(", ")}</p>}
                  </td>
                  <td className="px-3 py-3">{l.lavages}</td>
                  <td className="px-3 py-3">{euros(l.ca)}</td>
                  <td className="px-3 py-3">{l.panierMoyen === null ? "—" : euros(l.panierMoyen)}</td>
                  <td className="px-3 py-3">{l.acceptation === null ? "—" : `${l.acceptation} %`}</td>
                  <td className="px-3 py-3">{l.note === null ? "—" : `${String(l.note).replace(".", ",")} / 5`}</td>
                  <td className="px-3 py-3">{l.secteurId ? l.attente : "—"}</td>
                  <td className="px-3 py-3">{l.secteurId ? euros(l.part) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-[var(--muted)]">« En attente » : e-mails laissés par des personnes de ces codes postaux, toutes dates confondues.</p>
      </Section>

      <Section titre="Nouveau secteur"><NouveauSecteur /></Section>

      <Section titre="Licenciés">
        {licencies.length === 0 && <Panneau><p className="text-sm text-[var(--muted)]">Aucune candidature. Le formulaire est à l&apos;adresse /licence du site.</p></Panneau>}
        <ul className="flex flex-col gap-2">
          {licencies.map((l) => (
            <li key={l.id}>
              <Link href={`/back-office/reseau/licencies/${l.id}`} className="bo-panneau flex flex-wrap items-center justify-between gap-2 rounded-xl px-4 py-3 text-sm">
                <span><strong>{l.prenom} {l.nom}</strong> · {l.secteurs.map((s) => s.nom).join(", ") || l.villeSouhaitee || l.ville}</span>
                <span className={l.statut === "EN_ATTENTE" ? "text-[var(--warning)]" : "text-[var(--muted)]"}>{ETATS[l.statut]}</span>
              </Link>
            </li>
          ))}
        </ul>
      </Section>

      {factures.length > 0 && (
        <Section titre="Factures aux licenciés">
          <ul className="flex flex-col gap-2 text-sm">
            {factures.map((f) => (
              <li key={f.id} className="flex flex-wrap justify-between gap-2 rounded-lg border border-[var(--border)] px-4 py-3">
                <a href={`/api/reseau/factures/${f.id}`} target="_blank" className="text-[var(--accent-clair)]">{f.numero}</a>
                <span>{f.licencie.raisonSociale} · {libelleMois(f.mois)}</span>
                <span className="tabular-nums">{euros(f.totalTtc.toNumber())}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  );
}
