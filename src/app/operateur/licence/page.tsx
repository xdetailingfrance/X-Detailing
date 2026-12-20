import Link from "next/link";
import { redirect } from "next/navigation";
import { libelleMois } from "@/lib/comptabilite";
import { maLicence } from "@/lib/licenceConnectee";
import BoutonStripe from "./BoutonStripe";

export const dynamic = "force-dynamic";
const euros = (n: number) => n.toLocaleString("fr-FR", { style: "currency", currency: "EUR" });

const STRIPE = {
  PRET: "Compte prêt : vos paiements arrivent chez vous.",
  A_FAIRE: "À connecter pour être payé et ouvrir votre secteur.",
  A_TERMINER: "Inscription commencée : Stripe attend encore des informations.",
  INDISPONIBLE: "X Detailing vous préviendra dès que l'inscription sera ouverte.",
} as const;

export default async function PageMaLicence() {
  const l = await maLicence();
  if (!l) redirect("/operateur");
  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <Link href="/operateur" className="text-sm text-[var(--muted)]">← Ma semaine</Link>
      <div>
        <h1 className="text-2xl font-semibold">{l.raisonSociale}</h1>
        <p className="mt-1 text-sm text-[var(--muted)]">SIRET {l.siret}{l.statut !== "ACTIF" && " · compte suspendu"}</p>
      </div>
      <section className="bo-panneau flex flex-col gap-2 rounded-2xl p-5">
        <h2 className="font-medium">Mes paiements</h2>
        <p className="text-sm text-[var(--muted)]">{STRIPE[l.stripe]}</p>
        {(l.stripe === "A_FAIRE" || l.stripe === "A_TERMINER") && <BoutonStripe reprendre={l.stripe === "A_TERMINER"} />}
      </section>
      <section className="bo-panneau flex flex-col gap-2 rounded-2xl p-5">
        <h2 className="font-medium">Mon secteur</h2>
        {l.secteurs.length === 0 && <p className="text-sm text-[var(--muted)]">Aucun secteur pour le moment.</p>}
        {l.secteurs.map((s) => (
          <p key={s.id} className="text-sm">{s.nom} · {s.communes} commune{s.communes > 1 ? "s" : ""} · {s.enService ? "en service" : "pas encore ouvert"}</p>
        ))}
      </section>
      <section className="bo-panneau flex flex-col gap-1 rounded-2xl p-5 text-sm">
        <h2 className="mb-1 text-base font-medium first-letter:uppercase">{l.mois.libelle}</h2>
        <p>{l.mois.lavages} lavage{l.mois.lavages > 1 ? "s" : ""} · {euros(l.mois.ca)}</p>
        <p>Part X Detailing ({l.taux} %) : {euros(l.mois.part)}</p>
        <p className="font-semibold">Pour vous : {euros(l.mois.pourMoi)}</p>
        <p className="text-[var(--muted)]">Avant les frais de Stripe sur les paiements par carte.</p>
      </section>
      <section className="bo-panneau flex flex-col gap-2 rounded-2xl p-5 text-sm">
        <h2 className="text-base font-medium">Factures de X Detailing</h2>
        {l.factures.length === 0 && <p className="text-[var(--muted)]">La première arrive au début du mois qui suit votre premier lavage.</p>}
        {l.factures.map((f) => (
          <a key={f.id} href={`/api/operateur/licence/factures/${f.id}`} target="_blank" className="flex justify-between gap-3 border-t border-[var(--border)] pt-2">
            <span>{libelleMois(f.mois)} · {f.numero}</span>
            <span className="tabular-nums">{euros(f.totalTtc)}</span>
          </a>
        ))}
      </section>
    </div>
  );
}
