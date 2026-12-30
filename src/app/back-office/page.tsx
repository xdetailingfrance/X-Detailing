import Link from "next/link";
import { db } from "@/lib/db";
import { listerRendezVousAvecRelations } from "@/lib/queries";
import {
  dateParis,
  debutJourParis,
  debutSemaineParis,
  decalerJour,
  finJourParis,
  formatParis,
  jourParis,
} from "@/lib/heure";
import { heuresDeLaSemaine, lireGrille } from "@/lib/grilleCreneaux";
import { getSession } from "@/lib/session";
import { aLaPermission } from "@/lib/permissions";
import { prenomInterlocuteur } from "@/lib/lola";
import {
  indicateurs,
  serieCA,
  SOURCES,
  type Filtres,
  type Granularite,
  type Periode,
} from "@/lib/indicateurs";
import { titrePrestation } from "@/lib/prestationsPubliques";
import LolaAccueil from "@/components/lola/LolaAccueil";
import GraphiqueCA from "@/components/backoffice/GraphiqueCA";
import PlanningSemaine from "@/components/backoffice/PlanningSemaine";
import Repliable from "@/components/backoffice/Repliable";
import {
  EnTete,
  Panneau,
  Section,
  Stat,
  euros,
} from "@/components/backoffice/ui";
import type { SourceRendezVous } from "@/lib/types";

export const dynamic = "force-dynamic";

const LIBELLE_STATUT: Record<string, string> = {
  EN_ATTENTE: "En attente",
  CONFIRME: "Confirmé",
  EN_ROUTE: "En route",
  ARRIVE: "Arrivé",
  CONTROLE: "Contrôle & signature",
  PHOTOS_AVANT: "Photos avant",
  LAVAGE: "Prestation en cours",
  PHOTOS_APRES: "Photos après",
  PAIEMENT: "Paiement",
  EN_COURS: "En cours",
  TERMINE: "Terminé",
  ANNULE: "Annulé",
};

const PERIODES: { valeur: Periode; libelle: string }[] = [
  { valeur: "jour", libelle: "Aujourd'hui" },
  { valeur: "semaine", libelle: "Cette semaine" },
  { valeur: "mois", libelle: "Ce mois" },
  { valeur: "annee", libelle: "Cette année" },
  { valeur: "personnalisee", libelle: "Personnalisée" },
];

type Params = {
  periode?: string;
  du?: string;
  au?: string;
  operateur?: string;
  prestation?: string;
  source?: string;
  graphique?: string;
  /** Planning affiché sous les chiffres : jour affiché et portée. */
  jour?: string;
  vue?: string;
};

// Vue d'ensemble : la situation de X Detailing en un coup d'œil. Les
// montants ne sont visibles qu'avec la permission « finances ».
export default async function VueEnsemblePage({
  searchParams,
}: {
  searchParams: Promise<Params>;
}) {
  const params = await searchParams;
  const session = await getSession();
  const finances = !!session && aLaPermission(session.role, "finances");

   const filtres: Filtres = {
     periode: PERIODES.some((p) => p.valeur === params.periode)
       ? (params.periode as Periode)
       : "mois",
     du: params.du,
     au: params.au,
     operateurId: params.operateur || undefined,
     packId: params.prestation || undefined,
     source: SOURCES.some((s) => s.valeur === params.source)
       ? (params.source as SourceRendezVous)
       : undefined,
   };
   const granularite: Granularite =
     params.graphique === "semaine" || params.graphique === "annee"
       ? params.graphique
       : "mois";

   const maintenant = new Date();
   const [k, serie, operateurs, packs, rdvDuJour, prenom] = await Promise.all([
     indicateurs(filtres),
     finances ? serieCA(granularite, filtres) : Promise.resolve([]),
     db.operateur.findMany({ orderBy: { prenom: "asc" } }),
     db.pack.findMany({ orderBy: { createdAt: "asc" } }),
     listerRendezVousAvecRelations({
       dateHeure: {
         gte: debutJourParis(maintenant),
         lt: finJourParis(maintenant),
       },
     }),
     session ? prenomInterlocuteur(session) : null,
   ]);

   /*
   * Planning affiché sous les indicateurs. Semaine par défaut : une journée
   * seule ne dit pas si la tournée de jeudi est tenable, ni où placer un
   * report. La navigation passe par l'URL, donc une vue se partage et se
   * recharge à l'identique.
   */
  const aujourdhui = jourParis(maintenant);
  const jourVise = params.jour && /^\d{4}-\d{2}-\d{2}$/.test(params.jour) ? params.jour : aujourdhui;
  const vueJour = params.vue === "jour";
  const debutPlanning = vueJour ? jourVise : jourParis(debutSemaineParis(dateParis(jourVise, "12:00")));
  const joursPlanning = Array.from({ length: vueJour ? 1 : 7 }, (_, i) => decalerJour(debutPlanning, i));
  // Une seule colonne d'heures pour toute la semaine : l'union de la grille.
  const heuresSemaine = heuresDeLaSemaine(await lireGrille());
  const rdvPlanning = await listerRendezVousAvecRelations({
    dateHeure: {
      gte: dateParis(debutPlanning),
      lt: dateParis(decalerJour(joursPlanning[joursPlanning.length - 1], 1)),
    },
    statut: { not: "ANNULE" },
  });

  const lien = (changements: Partial<Params>) => {
     const p = new URLSearchParams(
       Object.entries({ ...params, ...changements }).filter(([, v]) => v) as [
         string,
         string,
       ][],
     );
     return `/back-office?${p.toString()}`;
   };
   const margeEstimee =
     k.caRealise -
      (filtres.periode === "mois" ? k.depensesMois + k.publiciteMois : 0);

   return (
     <div className="flex flex-col gap-8">
       <EnTete
         titre={prenom ? `Bonjour ${prenom}` : "Vue d'ensemble"}
         sousTitre={
           <span className="first-letter:uppercase">
             {formatParis(maintenant, {
               weekday: "long",
               day: "numeric",
               month: "long",
               year: "numeric",
             })}
           </span>
         }
       />

        {/* Filtres : une seule ligne au-dessus des indicateurs (repliés sur téléphone) */}
        {/* Les sept chiffres que la direction vient chercher, avant les
          filtres : ouvrir le back-office doit répondre « où en est-on ? »
          sans un clic. Les calculs sont inchangés, seule la présentation
          et l'ordre le sont. */}
      {finances && (
        <Section
          titre={`Argent — ${k.periode.libelle}`}
          aide="Réservé = prévu · Réalisé = prestations clôturées · Encaissé = validé par Stripe"
        >
          {/* Sept cartes : 2 sur téléphone, 4 puis 7 en largeur. Trois par
              rangée laisserait « Résultat estimé » seul sur la dernière. */}
          <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4 2xl:grid-cols-7">
            <Stat
              titre="CA réservé"
              valeur={euros(k.caReserve)}
              detail={`${k.nbReservations} réservation${k.nbReservations > 1 ? "s" : ""}`}
            />
            <Stat
              titre="CA réalisé"
              valeur={euros(k.caRealise)}
              detail={`${k.nbTermines} prestation${k.nbTermines > 1 ? "s" : ""} clôturée${k.nbTermines > 1 ? "s" : ""}`}
              ton="accent"
            />
            <Stat
              titre="CA encaissé"
              valeur={euros(k.encaisseVerifie, 2)}
              detail="Acomptes validés par Stripe"
            />
            <Stat
              titre="Espèces déclarées"
              valeur={euros(k.declareEspeces, 2)}
              detail="Par les opérateurs, à contrôler"
            />
            <Stat
              titre="Reste à recevoir"
              valeur={euros(k.resteARecevoir, 2)}
              detail="Sur les prestations clôturées"
              ton={k.resteARecevoir > 0 ? "negatif" : "normal"}
            />
            <Stat
              titre="Dépenses"
              valeur={euros(k.depensesMois + k.publiciteMois)}
              detail={`dont publicité ${euros(k.publiciteMois)} · ce mois`}
              href="/back-office/finances"
            />
            <Stat
              titre="Résultat estimé"
              valeur={filtres.periode === "mois" ? euros(margeEstimee) : "—"}
              detail={
                filtres.periode === "mois"
                  ? "CA réalisé − dépenses saisies"
                  : "Disponible sur la période « Ce mois »"
              }
              ton="estimation"
            />
          </div>
        </Section>
      )}

      <Section
        titre="Planning"
        aide={
          <Link href="/back-office/planning" className="underline hover:text-[var(--foreground)]">
            Vue complète
          </Link>
        }
      >
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <Link href={lien({ jour: decalerJour(debutPlanning, vueJour ? -1 : -7), vue: params.vue })} className="bo-bouton">
            ←
          </Link>
          <Link href={lien({ jour: aujourdhui, vue: params.vue })} className="bo-bouton">
            Aujourd&apos;hui
          </Link>
          <Link href={lien({ jour: decalerJour(debutPlanning, vueJour ? 1 : 7), vue: params.vue })} className="bo-bouton">
            →
          </Link>
          <span className="ml-1 text-[var(--muted)]">
            {vueJour
              ? formatParis(dateParis(debutPlanning, "12:00"), { weekday: "long", day: "numeric", month: "long" })
              : `${formatParis(dateParis(joursPlanning[0], "12:00"), { day: "numeric", month: "short" })} — ${formatParis(dateParis(joursPlanning[6], "12:00"), { day: "numeric", month: "short" })}`}
          </span>
          <Link
            href={lien({ jour: jourVise, vue: vueJour ? undefined : "jour" })}
            className="bo-bouton ml-auto"
          >
            {vueJour ? "Vue semaine" : "Vue jour"}
          </Link>
        </div>

        <PlanningSemaine
          jours={joursPlanning}
          heures={heuresSemaine}
          rendezVous={rdvPlanning}
          aujourdhui={aujourdhui}
        />
      </Section>

      <Repliable libelle={`Filtres · ${k.periode.libelle}`}>
          <form
            method="get"
            className="bo-panneau flex flex-wrap items-end gap-3 rounded-2xl p-3 text-sm"
          >
            <Champ libelle="Période">
              <select
                name="periode"
                defaultValue={filtres.periode}
                className="bo-champ"
              >
                {PERIODES.map((p) => (
                  <option key={p.valeur} value={p.valeur}>
                    {p.libelle}
                  </option>
                ))}
              </select>
            </Champ>
            <Champ libelle="Du">
              <input
                type="date"
                name="du"
                defaultValue={params.du}
                className="bo-champ"
              />
            </Champ>
            <Champ libelle="Au">
              <input
                type="date"
                name="au"
                defaultValue={params.au}
                className="bo-champ"
              />
            </Champ>
            <Champ libelle="Opérateur">
              <select
                name="operateur"
                defaultValue={params.operateur ?? ""}
                className="bo-champ"
              >
                <option value="">Tous</option>
                {operateurs.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.prenom} {o.nom}
                  </option>
                ))}
              </select>
            </Champ>
            <Champ libelle="Prestation">
              <select
                name="prestation"
                defaultValue={params.prestation ?? ""}
                className="bo-champ"
              >
                <option value="">Toutes</option>
                {packs.map((p) => (
                  <option key={p.id} value={p.id}>
                    {titrePrestation(p.id, p.nom)}
                  </option>
                ))}
            </select>
          </Champ>
          <Champ libelle="Source">
            <select
              name="source"
              defaultValue={params.source ?? ""}
              className="bo-champ"
            >
              <option value="">Toutes</option>
              {SOURCES.map((s) => (
                <option key={s.valeur} value={s.valeur}>
                  {s.libelle}
                </option>
              ))}
            </select>
          </Champ>
          {params.graphique && (
            <input type="hidden" name="graphique" value={params.graphique} />
          )}
          <button
            type="submit"
            className="rounded-lg bg-[var(--accent)] px-4 py-2 font-medium text-white transition hover:bg-[var(--accent-2)]"
          >
            Appliquer
          </button>
        </form>
      </Repliable>

      {finances && (
        <Section titre="Suivi" aide="Ratios et trésorerie, calculés sur la période filtrée">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Stat
                titre="Coût pub / réservation"
                valeur={
                  k.coutPubParReservation != null
                    ? euros(k.coutPubParReservation, 2)
                    : "—"
                }
                detail="Budget saisi ÷ réservations du mois"
                ton="estimation"
              />
              <Stat
                titre="Trésorerie"
                valeur="Banque non connectée"
                detail="Disponible après connexion bancaire"
                ton="indisponible"
              />
            </div>
          </Section>
        )}

        <Section titre="Activité">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat
              titre="Réservations aujourd'hui"
              valeur={String(k.rdvJour)}
              href="/back-office/planning"
            />
            <Stat
              titre="Prestations à venir"
              valeur={String(k.aVenir)}
              href="/back-office/reservations"
            />
            <Stat
              titre="Sans opérateur"
              valeur={String(k.enAttente)}
              detail="Clients en attente d'affectation"
              href="/back-office/reservations?statut=EN_ATTENTE"
              ton={k.enAttente ? "accent" : "normal"}
            />
            <Stat
              titre="Opérateurs actifs"
              valeur={String(k.operateursActifs)}
              href="/back-office/operateurs"
            />
            <Stat
              titre="Prestations terminées"
              valeur={String(k.nbTermines)}
              detail={k.periode.libelle}
            />
            <Stat
              titre="Devis envoyés"
              valeur={String(k.devisEnvoyes)}
              detail={k.periode.libelle}
              href="/back-office/devis"
            />
            <Stat
              titre="Transformation des devis"
              valeur={
                k.tauxTransformation != null ? `${k.tauxTransformation} %` : "—"
              }
              detail="Devis envoyés devenus réservation"
            />
            <Stat
              titre="Leads Meta"
              valeur="Meta non connecté"
              detail="Voir Leads Meta Ads"
              href="/back-office/leads"
              ton="indisponible"
            />
          </div>
        </Section>

        {finances && (
        <Panneau>
          <div className="mb-3 flex gap-2 text-xs">
            {(["semaine", "mois", "annee"] as Granularite[]).map((g) => (
              <a
                key={g}
                href={lien({ graphique: g })}
                className={`rounded-full border px-3 py-1 ${granularite === g ? "border-[var(--accent)] text-[var(--accent-clair)]" : "border-[var(--border)] text-[var(--muted)]"}`}
              >
                {g === "semaine"
                  ? "12 semaines"
                  : g === "mois"
                    ? "12 mois"
                    : "5 ans"}
              </a>
            ))}
          </div>
          <GraphiqueCA
            points={serie}
            titre="Chiffre d'affaires réservé et réalisé"
          />
        </Panneau>
      )}

        <Section titre="Rendez-vous du jour">
          <div className="bo-panneau overflow-x-auto rounded-2xl">
            <table className="w-full min-w-[620px] text-sm">
              <thead className="text-left text-[var(--muted)]">
                <tr>
                  <th className="px-4 py-3 font-medium">Heure</th>
                  <th className="px-4 py-3 font-medium">Client</th>
                  <th className="px-4 py-3 font-medium">Prestation</th>
                  <th className="px-4 py-3 font-medium">Opérateur</th>
                  <th className="px-4 py-3 font-medium">Statut</th>
                </tr>
              </thead>
              <tbody>
                {rdvDuJour.length === 0 && (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-4 py-6 text-center text-[var(--muted)]"
                    >
                      Aucun rendez-vous aujourd&apos;hui.
                    </td>
                  </tr>
                )}
                {rdvDuJour.map((r) => (
                  <tr
                    key={r.id}
                    className="border-t border-[var(--border)] hover:bg-white/[0.02]"
                  >
                    <td className="px-4 py-2.5 tabular-nums">
                      <a
                        href={`/back-office/rendez-vous/${r.id}`}
                        className="hover:text-[var(--accent-clair)]"
                      >
                        {formatParis(r.dateHeure, {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </a>
                    </td>
                    <td className="px-4 py-2.5">
                      {r.client.prenom} {r.client.nom}
                    </td>
                    <td className="px-4 py-2.5">
                      {titrePrestation(r.pack.id, r.pack.nom)}
                    </td>
                    <td className="px-4 py-2.5">
                      {r.operateur
                        ? `${r.operateur.prenom} ${r.operateur.nom}`
                        : "—"}
                    </td>
                    <td className="px-4 py-2.5">
                      {LIBELLE_STATUT[r.statut] ?? r.statut}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>

        {session && aLaPermission(session.role, "lola") && (
          <Section titre="Lola">
            <LolaAccueil prenom={prenom} />
          </Section>
        )}
      </div>
    );
}

function Champ({
  libelle,
  children,
}: {
  libelle: string;
  children: React.ReactNode;
}) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-[11px] uppercase tracking-wide text-[var(--muted)]">
        {libelle}
      </span>
      {children}
    </label>
  );
}

