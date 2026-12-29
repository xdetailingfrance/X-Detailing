import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getSession } from "@/lib/session";
import { aLaPermission } from "@/lib/permissions";
import NouvelOperateurForm from "./NouvelOperateurForm";
import StatutToggle from "./StatutToggle";
import AccesLaveur from "./AccesLaveur";
import HorairesForm from "./HorairesForm";
import CommissionForm from "./CommissionForm";
import ReglagesCommission from "./ReglagesCommission";
import { lireReglages } from "@/lib/commission";
import DomicileForm from "./DomicileForm";
import { EQUIPE } from "@/lib/reseau";
import SecteursPanel from "./SecteursPanel";
import { lireTranches } from "@/lib/deplacement";
import Indisponibilites from "@/components/Indisponibilites";
import { indisponibilitesOperateur } from "@/lib/indisponibilites";
import { HEURES_CRENEAUX, HEURES_CRENEAUX_DIMANCHE, HEURES_CRENEAUX_SAMEDI } from "@/lib/disponibilites";
import { jourParis } from "@/lib/heure";

export const dynamic = "force-dynamic";

// Réservé au rôle OWNER (défense en profondeur, déjà filtré par le middleware).
export default async function OperateursPage() {
  const session = await getSession();
  if (!session || !aLaPermission(session.role, "operateurs")) redirect("/back-office");

  const operateurs = await db.operateur.findMany({ where: EQUIPE, include: { secteur: true, utilisateur: { select: { email: true } } }, orderBy: [{ statut: "asc" }, { nom: "asc" }] });
  const reglages = await lireReglages();
  const secteurs = await db.secteur.findMany({ where: { reseau: false }, include: { operateurs: true }, orderBy: { nom: "asc" } });
  const attente = await db.inscriptionAttente.findMany({ orderBy: { createdAt: "desc" }, take: 500 });
  // Congés à venir : le passé ne se bloque plus, et l'écran n'a pas à le
  // montrer.
  const aujourdhui = jourParis(new Date());
  const congés = await Promise.all(
    operateurs.map(async (o) => ({ id: o.id, blocages: await indisponibilitesOperateur(o.id, aujourdhui) }))
  );
  const lignesSecteurs = secteurs.map((s) => ({
    id: s.id,
    nom: s.nom,
    ville: s.ville,
    rayonKm: s.rayonKm,
    bareme: (lireTranches(s.tranches) ?? []).map((t) => `${t.jusquaKm}:${t.prix}`).join(", "),
    couvert: s.latitude != null && s.longitude != null && s.rayonKm != null,
    operateurs: s.operateurs.map((o) => `${o.prenom} ${o.nom}`),
  }));

    return (
      <div className="flex flex-col gap-8">
        <h1 className="text-xl md:text-2xl font-semibold">Opérateurs</h1>

         <NouvelOperateurForm secteurs={secteurs} />

         <SecteursPanel secteurs={lignesSecteurs} />

        {attente.length > 0 && (
          <section className="flex flex-col gap-3">
            <div>
              <h2 className="font-medium">Villes demandées</h2>
              <p className="text-sm text-[var(--muted)] mt-0.5">
                {attente.length} personne{attente.length > 1 ? "s" : ""} hors zone attend{attente.length > 1 ? "ent" : ""} l&apos;ouverture de leur ville.
              </p>
            </div>
            <ul className="flex flex-col gap-2">
              {[...Map.groupBy(attente, (a) => `${a.ville} (${a.codePostal})`)]
                .sort((a, b) => b[1].length - a[1].length)
                .map(([ville, inscrits]) => (
                  <li key={ville} className="rounded-lg border border-[var(--border)] px-4 py-3 text-sm">
                    <details>
                      <summary className="cursor-pointer">
                        {ville} · {inscrits.length}
                      </summary>
                      <p className="mt-2 break-words text-[var(--muted)]">{inscrits.map((i) => i.email).join(", ")}</p>
                    </details>
                  </li>
                ))}
            </ul>
          </section>
        )}

        <ReglagesCommission commissionActive={reglages.commissionActive} tauxCommissionDefaut={reglages.tauxCommissionDefaut} />

        <div className="rounded-lg border border-[var(--border)] overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead className="bg-[var(--surface)] text-[var(--muted)] text-left">
              <tr>
                <th className="px-4 py-2">Nom</th>
                <th className="px-4 py-2">Accès à l&apos;application</th>
                <th className="px-4 py-2">Secteur</th>
                <th className="px-4 py-2">Domicile (départ des trajets)</th>
                <th className="px-4 py-2">Horaires</th>
                <th className="px-4 py-2">Kangoo</th>
                <th className="px-4 py-2">Statut</th>
                <th className="px-4 py-2" />
              </tr>
            </thead>
            <tbody>
              {operateurs.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-6 text-center text-[var(--muted)]">
                    Aucun opérateur pour le moment.
                  </td>
                </tr>
              )}

      {operateurs.map((op) => (
                <tr key={op.id} className="border-t border-[var(--border)]">
                  <td className="px-4 py-2">
                    {op.prenom} {op.nom}
                  </td>
                  <td className="px-4 py-2 align-top">
                    {op.utilisateur ? (
                      <span className="break-all text-[var(--muted)]">{op.utilisateur.email}</span>
                    ) : session.role === "OWNER" ? (
                      <AccesLaveur operateurId={op.id} nom={`${op.prenom} ${op.nom}`} email={op.email} envoye={op.accesExpireLe !== null} />
                    ) : (
                      <span className="text-[var(--muted)]">Pas d&apos;accès</span>
                    )}
                  </td>
                  <td className="px-4 py-2">{op.secteur?.nom ?? "—"}</td>
                  <td className="px-4 py-2 align-top">
                    <DomicileForm
                      operateurId={op.id}
                      adresseDomicile={op.adresseDomicile}
                      geocode={op.latitudeDomicile != null && op.longitudeDomicile != null}
                    />
                  </td>
                  <td className="px-4 py-2 align-top">
                    <HorairesForm operateurId={op.id} heureDebut={op.heureDebut} heureFin={op.heureFin} />
                    <CommissionForm
                      operateurId={op.id}
                      sousLicence={op.sousLicence}
                      tauxCommission={Number(op.tauxCommission)}
                      tauxDefaut={reglages.tauxCommissionDefaut}
                    />
                  </td>
                  <td className="px-4 py-2">{op.kangooImmatriculation ?? "—"}</td>
                  <td className="px-4 py-2">
                    <span
                      className={
                        op.statut === "ACTIF" ? "text-[var(--success)]" : "text-[var(--danger)]"
                      }
                    >
                      {op.statut === "ACTIF" ? "Actif" : "Suspendu"}
                    </span>
                  </td>
                  <td className="px-4 py-2">
                    <StatutToggle operateurId={op.id} statut={op.statut} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <section className="flex flex-col gap-4">
          <div>
            <h2 className="font-medium">Congés et repos</h2>
            <p className="text-sm text-[var(--muted)] mt-0.5">
              Un jour ou un créneau bloqué ici disparaît du site : personne ne peut plus le
              réserver, et l&apos;affectation ne le propose plus. Les rendez-vous déjà pris, eux,
              restent au planning.
            </p>
          </div>
          {operateurs.map((op) => (
            <div key={op.id} className="rounded-lg border border-[var(--border)] p-4 flex flex-col gap-3">
              <h3 className="text-sm font-medium">
                {op.prenom} {op.nom}
              </h3>
              <Indisponibilites
                base={`/api/operateurs/${op.id}/indisponibilites`}
                blocages={congés.find((c) => c.id === op.id)?.blocages ?? []}
                heuresSemaine={HEURES_CRENEAUX}
                heuresSamedi={HEURES_CRENEAUX_SAMEDI}
                heuresDimanche={HEURES_CRENEAUX_DIMANCHE}
              />
            </div>
          ))}
        </section>
      </div>
    );
}

