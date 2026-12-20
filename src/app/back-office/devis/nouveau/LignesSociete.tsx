"use client";

import { euros } from "@/lib/pro";
import { libelleDuree, TAUX_TVA_DEVIS, totauxDevis, type LigneDevis } from "@/lib/devisSociete";

/** Une ligne en cours de saisie : les nombres restent du texte, virgule comprise. */
export type LigneSaisie = { cle: number; libelle: string; passages: string; prixHt: string; rythme: LigneDevis["rythme"] };

const nombre = (t: string) => (t.trim() === "" ? NaN : Number(t.trim().replace(/\s/g, "").replace(",", ".")));
let compteur = 0;
export const ligneVide = (): LigneSaisie => ({ cle: ++compteur, libelle: "", passages: "1", prixHt: "", rythme: "MOIS" });
export const versSaisie = (l: LigneDevis): LigneSaisie => ({
  cle: ++compteur,
  libelle: l.libelle,
  passages: String(l.passages),
  prixHt: String(l.prixHt).replace(".", ","),
  rythme: l.rythme,
});
export const versLignes = (lignes: LigneSaisie[]): LigneDevis[] =>
  lignes.map((l) => ({ libelle: l.libelle.trim(), passages: nombre(l.passages), prixHt: nombre(l.prixHt), rythme: l.rythme }));

const CHAMP = "rounded-md bg-[var(--surface-2)] border border-[var(--border)] px-3 py-2 text-sm";
const DUREES = [null, 3, 6, 12, 24];

/** Durée, lignes libres hors taxes et total : le cœur d'un devis de société. */
export default function LignesSociete({
  lignes,
  dureeMois,
  onLignes,
  onDuree,
}: {
  lignes: LigneSaisie[];
  dureeMois: number | null;
  onLignes: (l: LigneSaisie[]) => void;
  onDuree: (d: number | null) => void;
}) {
  const changer = (cle: number, patch: Partial<LigneSaisie>) =>
    onLignes(lignes.map((l) => (l.cle === cle ? { ...l, ...patch } : l)));
  // Les lignes incomplètes n'entrent pas au total, plutôt que d'afficher « NaN ».
  const totaux = totauxDevis(
    versLignes(lignes).filter((l) => Number.isFinite(l.passages) && Number.isFinite(l.prixHt)),
    dureeMois
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2 text-sm">
        <span className="text-[var(--muted)]">Durée</span>
        <div className="flex flex-wrap items-center gap-2">
          {DUREES.map((d) => (
            <button
              key={d ?? 0}
              type="button"
              aria-pressed={dureeMois === d}
              onClick={() => onDuree(d)}
              className={`rounded-md border px-3 py-1.5 transition ${
                dureeMois === d ? "border-[var(--accent)] bg-[var(--accent)]/10" : "border-[var(--border)] hover:bg-[var(--surface-2)]"
              }`}
            >
              {libelleDuree(d)}
            </button>
          ))}
          <label className="flex items-center gap-2 text-[var(--muted)]">
            ou
            <input
              type="number"
              min={1}
              max={60}
              value={dureeMois ?? ""}
              onChange={(e) => onDuree(e.target.value ? Math.max(1, Math.round(Number(e.target.value))) : null)}
              aria-label="Durée en mois"
              className={`w-20 ${CHAMP} text-[var(--foreground)]`}
            />
            mois
          </label>
        </div>
      </div>

      {lignes.map((l, i) => (
        <fieldset key={l.cle} className="grid grid-cols-2 gap-3 rounded-md border border-[var(--border)] p-3 sm:grid-cols-4">
          <legend className="px-1 text-xs text-[var(--muted)]">Ligne {i + 1}</legend>
          <label className="col-span-2 flex flex-col gap-1 text-sm sm:col-span-4">
            <span className="text-[var(--muted)]">Prestation</span>
            <input required maxLength={120} value={l.libelle} onChange={(e) => changer(l.cle, { libelle: e.target.value })} placeholder="Nettoyage extérieur" className={CHAMP} />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-[var(--muted)]">Passages</span>
            <input required inputMode="numeric" value={l.passages} onChange={(e) => changer(l.cle, { passages: e.target.value })} className={CHAMP} />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-[var(--muted)]">Prix HT en tout</span>
            <input required inputMode="decimal" value={l.prixHt} onChange={(e) => changer(l.cle, { prixHt: e.target.value })} placeholder="200" className={CHAMP} />
          </label>
          {dureeMois != null && (
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-[var(--muted)]">Rythme</span>
              <select value={l.rythme} onChange={(e) => changer(l.cle, { rythme: e.target.value as LigneDevis["rythme"] })} className={CHAMP}>
                <option value="MOIS">Chaque mois</option>
                <option value="UNE_FOIS">Une seule fois</option>
              </select>
            </label>
          )}
          {lignes.length > 1 && (
            <button
              type="button"
              onClick={() => onLignes(lignes.filter((x) => x.cle !== l.cle))}
              className="self-end justify-self-start py-2 text-sm text-[var(--muted)] underline underline-offset-4 hover:text-[var(--danger)]"
            >
              Retirer
            </button>
          )}
        </fieldset>
      ))}
      <button
        type="button"
        disabled={lignes.length >= 20}
        onClick={() => onLignes([...lignes, ligneVide()])}
        className="self-start rounded-md border border-[var(--border)] px-3 py-1.5 text-sm hover:border-[var(--accent)] disabled:opacity-50"
      >
        Ajouter une ligne
      </button>

      <div className="flex flex-col gap-1 rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-3 py-3 text-sm">
        {dureeMois != null && <Ligne libelle="Par mois, HT" valeur={euros(totaux.mensuelHt)} />}
        <Ligne libelle={`${totaux.passages} passage${totaux.passages > 1 ? "s" : ""}${dureeMois ? ` sur ${libelleDuree(dureeMois)}` : ""}, HT`} valeur={euros(totaux.ht)} />
        <Ligne libelle={`TVA ${Math.round(TAUX_TVA_DEVIS * 100)} %`} valeur={euros(totaux.tva)} />
        <div className="mt-1 flex justify-between border-t border-[var(--border)] pt-2">
          <span>Total TTC</span>
          <strong>{euros(totaux.ttc)}</strong>
        </div>
      </div>
    </div>
  );
}

function Ligne({ libelle, valeur }: { libelle: string; valeur: string }) {
  return (
    <div className="flex justify-between">
      <span className="text-[var(--muted)]">{libelle}</span>
      <span>{valeur}</span>
    </div>
  );
}
