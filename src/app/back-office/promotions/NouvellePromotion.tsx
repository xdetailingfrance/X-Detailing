"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { prixRemise, type ReglePromotion } from "@/lib/promotions";
import { euros } from "@/components/backoffice/ui";

type Formule = {
  id: string;
  nom: string;
  prixMin: number | null;
  /** Le prix déjà remisé par une opération en cours, s'il y en a une. */
  prixActuel: number | null;
  promoActuelle: string | null;
};

/**
 * Création d'une opération, avec l'aperçu du prix sous les yeux.
 *
 * L'aperçu n'est pas un ornement : « -30 € » et « -20 % » ne disent rien du
 * prix qui s'affichera, et une remise se décide sur le montant final, pas
 * sur son pourcentage.
 */
export default function NouvellePromotion({ formules }: { formules: Formule[] }) {
  const router = useRouter();
  const [packId, setPackId] = useState("");
  const [nom, setNom] = useState("");
  const [type, setType] = useState<"POURCENT" | "MONTANT">("POURCENT");
  const [valeur, setValeur] = useState("");
  const [mention, setMention] = useState("");
  const [debut, setDebut] = useState("");
  const [fin, setFin] = useState("");
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  const nombre = Number(valeur.replace(",", "."));
  const regle: ReglePromotion = {
    id: "apercu",
    packId: packId || null,
    nom,
    mention: null,
    type,
    valeur: Number.isFinite(nombre) ? nombre : 0,
    debut: null,
    fin: null,
    actif: true,
  };
  // Aperçu des formules concernées. Jamais de cumul : si une opération
  // tourne déjà et remise davantage, c'est elle que le client continuera de
  // voir — l'aperçu le dit plutôt que de promettre un prix qui n'arrivera
  // pas.
  const concernees = packId ? formules.filter((f) => f.id === packId) : formules;
  const apercu = concernees
    .filter((f): f is Formule & { prixMin: number } => f.prixMin !== null)
    .map((f) => {
      const propose = prixRemise(f.prixMin, regle);
      const conserve = f.prixActuel !== null && f.prixActuel <= propose;
      return {
        nom: f.nom,
        avant: f.prixMin,
        apres: conserve ? f.prixActuel! : propose,
        conserve: conserve ? f.promoActuelle : null,
      };
    });

  async function envoyer(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErreur(null);
    setEnCours(true);
    const res = await fetch("/api/promotions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        packId: packId || null,
        nom,
        type,
        valeur: nombre,
        mention: mention || null,
        debut: debut || null,
        fin: fin || null,
      }),
    });
    setEnCours(false);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setErreur(data.error ?? "Création impossible.");
      return;
    }
    setNom("");
    setValeur("");
    setMention("");
    setDebut("");
    setFin("");
    router.refresh();
  }

  const champ = "rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm";

  return (
    <form onSubmit={envoyer} className="bo-panneau flex flex-col gap-4 rounded-2xl p-4 md:p-5">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-[var(--muted)]">Formule</span>
          <select value={packId} onChange={(e) => setPackId(e.target.value)} className={champ}>
            <option value="">Toutes les formules</option>
            {formules.map((f) => (
              <option key={f.id} value={f.id}>
                {f.nom}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-[var(--muted)]">Nom de l&apos;opération</span>
          <input
            required
            value={nom}
            onChange={(e) => setNom(e.target.value)}
            placeholder="Offre de lancement"
            className={champ}
          />
        </label>
        <div className="grid grid-cols-[1fr_auto] gap-2">
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-[var(--muted)]">Remise</span>
            <input
              required
              inputMode="decimal"
              value={valeur}
              onChange={(e) => setValeur(e.target.value)}
              placeholder={type === "POURCENT" ? "20" : "30"}
              className={champ}
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-[var(--muted)]">Unité</span>
            <select
              value={type}
              onChange={(e) => setType(e.target.value as "POURCENT" | "MONTANT")}
              className={champ}
            >
              <option value="POURCENT">%</option>
              <option value="MONTANT">€</option>
            </select>
          </label>
        </div>
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-[var(--muted)]">Début</span>
          <input type="date" value={debut} onChange={(e) => setDebut(e.target.value)} className={champ} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-[var(--muted)]">Fin</span>
          <input type="date" value={fin} onChange={(e) => setFin(e.target.value)} className={champ} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-[var(--muted)]">Étiquette affichée</span>
          <input
            value={mention}
            onChange={(e) => setMention(e.target.value)}
            placeholder={type === "POURCENT" ? `-${valeur || "20"} %` : `-${valeur || "30"} €`}
            className={champ}
          />
        </label>
      </div>

      <p className="text-xs text-[var(--muted)]">
        Sans date de début, l&apos;opération démarre tout de suite. Sans date de fin, elle court jusqu&apos;à ce que
        vous l&apos;arrêtiez. La remise porte sur la formule, pas sur les options.
      </p>

      {apercu.length > 0 && nombre > 0 && (
        <div className="rounded-xl border border-[var(--accent)]/30 bg-[var(--accent)]/5 p-3 text-sm">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--muted)]">
            Ce que le client verra
          </p>
          <ul className="mt-2 flex flex-col gap-1">
            {apercu.map((a) => (
              <li key={a.nom} className="flex flex-wrap items-baseline gap-2 tabular-nums">
                <span className="text-[var(--muted)]">{a.nom} — à partir de</span>
                <span className="font-semibold">{euros(a.apres, 2)}</span>
                <span className="text-[var(--muted)] line-through">{euros(a.avant, 2)}</span>
                {a.conserve && (
                  <span className="text-[var(--warning)]">
                    « {a.conserve} » remise déjà davantage : c&apos;est elle qui s&apos;applique.
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={enCours}
          className="rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-medium transition hover:bg-[var(--accent-2)] disabled:opacity-50"
        >
          {enCours ? "Création…" : "Lancer l'opération"}
        </button>
        {erreur && <p className="text-sm text-[var(--danger)]">{erreur}</p>}
      </div>
    </form>
  );
}
