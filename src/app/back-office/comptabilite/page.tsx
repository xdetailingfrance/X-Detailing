import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { aLaPermission } from "@/lib/permissions";
import { EnTete, Section, Stat, euros } from "@/components/backoffice/ui";
import { formatParis } from "@/lib/heure";
import {
  LIBELLE_CATEGORIE,
  contenuDuMois,
  historiqueExports,
  libelleMois,
  moisDisponibles,
  type CategorieFournisseur,
} from "@/lib/comptabilite";
import PanneauExport from "./PanneauExport";
import FournisseursPanel from "./FournisseursPanel";

export const dynamic = "force-dynamic";

/**
 * Comptabilité : transmettre un mois entier au comptable.
 *
 * Il fallait télécharger les factures une par une. Le mois se choisit ici,
 * et part en un seul PDF — factures clients, factures fournisseurs, ou les
 * deux — précédé d'un récapitulatif chiffré.
 *
 * Réservé aux rôles qui touchent aux finances.
 */
export default async function ComptabilitePage({
  searchParams,
}: {
  searchParams: Promise<{ mois?: string }>;
}) {
  const session = await getSession();
  if (!session || !aLaPermission(session.role, "finances")) redirect("/back-office");

  const params = await searchParams;
  const mois = await moisDisponibles();
  const choisi = params.mois && /^\d{4}-(0[1-9]|1[0-2])$/.test(params.mois) ? params.mois : mois[0];
  const contenu = await contenuDuMois(choisi);
  const exports = await historiqueExports();

  return (
    <div className="flex flex-col gap-8">
      <EnTete
        titre="Comptabilité"
        sousTitre="Le dossier d'un mois, en un seul PDF à transmettre au comptable."
      />

      <PanneauExport mois={mois} choisi={choisi} libelle={libelleMois(choisi)} />

      <Section titre={`Pièces de ${libelleMois(choisi)}`}>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat
            titre="Factures clients"
            valeur={String(contenu.clients.length)}
            detail={euros(contenu.totalClients, 2)}
            ton="accent"
          />
          <Stat
            titre="Factures fournisseurs"
            valeur={String(contenu.fournisseurs.length)}
            detail={euros(contenu.totalFournisseurs, 2)}
          />
          <Stat
            titre="Solde du mois"
            valeur={euros(contenu.totalClients - contenu.totalFournisseurs, 2)}
            detail="Clients − fournisseurs"
            ton={contenu.totalClients - contenu.totalFournisseurs >= 0 ? "positif" : "negatif"}
          />
          <Stat titre="Exports déjà faits" valeur={String(exports.filter((e) => e.mois === choisi).length)} />
        </div>
      </Section>

      {contenu.clients.length > 0 && (
        <Section titre="Factures clients du mois" aide="Dans l'ordre chronologique d'émission">
          <div className="bo-panneau overflow-x-auto rounded-2xl">
            <table className="w-full min-w-[560px] text-sm">
              <thead className="text-left text-[var(--muted)]">
                <tr>
                  <th className="px-4 py-3 font-medium">Numéro</th>
                  <th className="px-4 py-3 font-medium">Date</th>
                  <th className="px-4 py-3 font-medium">Client</th>
                  <th className="px-4 py-3 text-right font-medium">Montant TTC</th>
                </tr>
              </thead>
              <tbody>
                {contenu.clients.map((f) => (
                  <tr key={f.id} className="border-t border-[var(--border)]">
                    <td className="px-4 py-2 font-medium tabular-nums">{f.numeroFacture}</td>
                    <td className="px-4 py-2 tabular-nums text-[var(--muted)]">
                      {formatParis(f.date, { dateStyle: "short" })}
                    </td>
                    <td className="px-4 py-2">{f.client}</td>
                    <td className="px-4 py-2 text-right tabular-nums">{euros(f.montantTtc, 2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>
      )}

      <FournisseursPanel
        mois={choisi}
        factures={contenu.fournisseurs.map((f) => ({
          id: f.id,
          fournisseur: f.fournisseur,
          reference: f.reference,
          date: f.date.toISOString().slice(0, 10),
          montantTtc: f.montantTtc,
          categorie: LIBELLE_CATEGORIE[f.categorie as CategorieFournisseur] ?? f.categorie,
          nomFichier: f.nomFichier,
        }))}
      />

      <Section titre="Exports déjà transmis" aide="Un mois peut être regénéré : les pièces arrivent parfois en retard">
        <div className="bo-panneau overflow-x-auto rounded-2xl">
          <table className="w-full min-w-[560px] text-sm">
            <thead className="text-left text-[var(--muted)]">
              <tr>
                <th className="px-4 py-3 font-medium">Mois</th>
                <th className="px-4 py-3 font-medium">Périmètre</th>
                <th className="px-4 py-3 font-medium">Pièces</th>
                <th className="px-4 py-3 font-medium">Généré le</th>
                <th className="px-4 py-3 font-medium">Par</th>
              </tr>
            </thead>
            <tbody>
              {exports.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-[var(--muted)]">
                    Aucun export pour l&apos;instant.
                  </td>
                </tr>
              )}
              {exports.map((e) => (
                <tr key={e.id} className="border-t border-[var(--border)]">
                  <td className="px-4 py-2 tabular-nums">{libelleMois(e.mois)}</td>
                  <td className="px-4 py-2 text-[var(--muted)]">{e.perimetre.toLowerCase()}</td>
                  <td className="px-4 py-2 tabular-nums">
                    {e.nbFacturesClients} client{e.nbFacturesClients > 1 ? "s" : ""} ·{" "}
                    {e.nbFacturesFournisseurs} fournisseur{e.nbFacturesFournisseurs > 1 ? "s" : ""}
                  </td>
                  <td className="px-4 py-2 tabular-nums text-[var(--muted)]">
                    {formatParis(e.createdAt, { dateStyle: "short", timeStyle: "short" })}
                  </td>
                  <td className="px-4 py-2 text-[var(--muted)]">{e.generePar ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
    </div>
  );
}
