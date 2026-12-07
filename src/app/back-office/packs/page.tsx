import { redirect } from "next/navigation";
import { db, sansDecimal } from "@/lib/db";
import { getSession } from "@/lib/session";
import { aLaPermission } from "@/lib/permissions";
import { EnTete, Panneau, Section } from "@/components/backoffice/ui";
import { etatPromotion, mentionPromotion } from "@/lib/promotions";
import { listerPromotions } from "@/lib/queries";
import TarifGrid from "./TarifGrid";
import NouvelleOptionForm from "./NouvelleOptionForm";
import FormuleForm from "./FormuleForm";
import NouvelleFormule from "./NouvelleFormule";

export const dynamic = "force-dynamic";

// Moteur de tarification administrable — section 3 & 16 du cahier des
// charges. Modifier un tarif ici n'affecte jamais les RDV déjà créés (le
// prix est figé sur le RDV au moment de la réservation).
// Réservé au rôle OWNER (défense en profondeur, déjà filtré par le middleware).
export default async function PacksPage() {
  const session = await getSession();
  if (!session || !aLaPermission(session.role, "tarifs")) redirect("/back-office");

  // Les formules retirées de la vente figurent aussi : c'est ici qu'on les
  // remet en ligne, et une formule invisible de son propre écran de gestion
  // est une formule perdue.
  const [packs, options, promotions] = await Promise.all([
    db.pack.findMany({ include: { tarifs: true }, orderBy: [{ actif: "desc" }, { createdAt: "asc" }] }),
    db.option.findMany({ orderBy: [{ groupe: "asc" }, { ordre: "asc" }, { nom: "asc" }] }),
    listerPromotions(),
  ]);
  const maintenant = new Date();
  const enCours = promotions.filter((p) => etatPromotion(p, maintenant) === "EN_COURS");

  return (
    <div className="flex flex-col gap-8">
      <EnTete
        titre="Formules, tarifs et options"
        sousTitre="Grille de prix par gabarit de véhicule. Une case vide signifie « à paramétrer » : le gabarit n'est alors pas proposé à la réservation."
      />

      <Section
        titre="Formules"
        aide={
          <a href="/back-office/promotions" className="hover:text-[var(--accent-clair)]">
            {enCours.length > 0
              ? `${enCours.length} promotion${enCours.length > 1 ? "s" : ""} en cours →`
              : "Lancer une promotion →"}
          </a>
        }
      >
        <div className="flex flex-col gap-3">
          {packs.map((pack) => {
            const tarifs = pack.tarifs.map((t) => t.prix.toNumber());
            // La promotion la plus avantageuse sur le tarif le plus bas :
            // de quoi vérifier d'un coup d'œil ce que le site annonce.
            const remises = promotions
              .filter((p) => (p.packId === null || p.packId === pack.id) && etatPromotion(p, maintenant) === "EN_COURS")
              .map((p) => mentionPromotion(p));
            return (
              <Panneau key={pack.id} className="flex flex-col gap-4">
                <div className="flex flex-wrap items-center gap-2">
                  {!pack.actif && (
                    <span className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] uppercase tracking-wide text-[var(--muted)]">
                      Retirée de la vente
                    </span>
                  )}
                  {remises.map((m) => (
                    <span
                      key={m}
                      className="rounded-full bg-[var(--accent)] px-2 py-0.5 text-[11px] font-semibold text-white"
                    >
                      {m}
                    </span>
                  ))}
                  {tarifs.length === 0 && (
                    <span className="rounded-full border border-[var(--warning)]/40 px-2 py-0.5 text-[10px] uppercase tracking-wide text-[var(--warning)]">
                      Aucun tarif
                    </span>
                  )}
                </div>
                <FormuleForm
                  pack={{
                    id: pack.id,
                    nom: pack.nom,
                    description: pack.description,
                    dureeMinMinutes: pack.dureeMinMinutes,
                    dureeMaxMinutes: pack.dureeMaxMinutes,
                    actif: pack.actif,
                  }}
                />
                <div className="border-t border-[var(--border)] pt-4">
                  <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--muted)]">
                    Tarifs par gabarit
                  </p>
                  <TarifGrid
                    packId={pack.id}
                    tarifs={pack.tarifs.map((t) => ({ categorie: t.categorie, prix: t.prix.toString() }))}
                  />
                </div>
              </Panneau>
            );
          })}
          <NouvelleFormule />
        </div>
      </Section>

      <Section titre="Options" aide="Jamais remisées par une promotion : elle porte sur la formule.">
        <div className="flex flex-col gap-4">
          <Panneau>
            <NouvelleOptionForm />
          </Panneau>
          <div className="bo-panneau overflow-x-auto rounded-2xl">
            <table className="w-full min-w-[560px] text-sm">
              <thead className="text-left text-[var(--muted)]">
                <tr>
                  <th className="px-4 py-2 font-medium">Nom</th>
                  <th className="px-4 py-2 font-medium">Rubrique</th>
                  <th className="px-4 py-2 font-medium">Prix</th>
                </tr>
              </thead>
              <tbody>
                {options.length === 0 && (
                  <tr>
                    <td colSpan={3} className="px-4 py-6 text-center text-[var(--muted)]">
                      Aucune option pour le moment.
                    </td>
                  </tr>
                )}
                {sansDecimal(options).map((o) => (
                  <tr key={o.id} className="border-t border-[var(--border)]">
                    <td className="px-4 py-2">
                      {o.nom}
                      {!o.actif && <span className="ml-2 text-xs text-[var(--muted)]">(désactivée)</span>}
                    </td>
                    <td className="px-4 py-2 text-[var(--muted)]">{o.groupe ?? "—"}</td>
                    <td className="px-4 py-2 tabular-nums">{o.prix} €</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </Section>
    </div>
  );
}
