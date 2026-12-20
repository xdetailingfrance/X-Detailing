"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Section } from "@/components/backoffice/ui";
import { BOUTON, envoyer } from "../../envoyer";

type Props = { id: string; statut: "EN_ATTENTE" | "ACTIF" | "SUSPENDU" | "REFUSE"; manque: string[]; attestation: string | null; taux: number | null; acces: boolean; sansSecteur: boolean; secteurs: { id: string; nom: string }[] };
type Reponse = { lien?: string; envoye?: boolean; aVenir?: number } | null;

export default function ActionsLicencie({ id, statut, manque, attestation, taux, acces, sansSecteur, secteurs }: Props) {
  const router = useRouter();
  const [secteurId, setSecteurId] = useState(secteurs[0]?.id ?? "");
  const [part, setPart] = useState(taux === null ? "" : String(taux).replace(".", ","));
  const [message, setMessage] = useState<{ ok: boolean; texte: string; lien?: string } | null>(null);
  const [occupe, setOccupe] = useState(false);
  const [arme, setArme] = useState<"suspendre" | "refuser" | null>(null);

  async function agir(corps: unknown, fait: string, chemin = `/api/reseau/licencies/${id}`) {
    setOccupe(true);
    const r = await envoyer<Reponse>(chemin, "POST", corps);
    setOccupe(false);
    setArme(null);
    if ("erreur" in r) return setMessage({ ok: false, texte: r.erreur });
    const v = r.valeur;
    const suite = v?.lien ? (v.envoye ? " Le lien lui a été envoyé par e-mail." : " L'e-mail n'est pas parti : copiez-lui ce lien.") : v?.aVenir ? ` ${v.aVenir} lavage${v.aVenir > 1 ? "s" : ""} déjà prévu${v.aVenir > 1 ? "s" : ""} : à confier à quelqu'un ou à annuler.` : "";
    setMessage({ ok: true, texte: fait + suite, lien: v?.lien && !v.envoye ? `${window.location.origin}${v.lien}` : undefined });
    router.refresh();
  }
  const choixSecteur = (
    <label className="flex flex-col gap-1 text-sm">
      Secteur
      <select className="bo-champ" value={secteurId} onChange={(e) => setSecteurId(e.target.value)} required>
        {secteurs.length === 0 && <option value="">Aucun secteur libre : créez-en un</option>}
        {secteurs.map((s) => <option key={s.id} value={s.id}>{s.nom}</option>)}
      </select>
    </label>
  );
  const choixPart = <label className="flex flex-col gap-1 text-sm">Part X Detailing (%)<input className="bo-champ w-40" inputMode="decimal" value={part} onChange={(e) => setPart(e.target.value)} placeholder="Sur le prix TTC" required /></label>;

  return (
    <div className="flex flex-col gap-6">
      <Section titre="Assurance RC pro">
        <p className="text-sm">
          {attestation ? <><a className="text-[var(--accent-clair)]" href={`/api/reseau/licencies/${id}/assurance`} target="_blank">Ouvrir l&apos;attestation</a>, {attestation}</> : "Aucune attestation déposée."}
        </p>
        <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); void agir(new FormData(e.currentTarget), "Attestation enregistrée.", `/api/reseau/licencies/${id}/assurance`); }}>
          <label className="flex flex-col gap-1 text-sm">{attestation ? "Remplacer (4 Mo maximum)" : "Déposer (4 Mo maximum)"}<input className="bo-champ" type="file" name="assurance" accept="application/pdf,image/jpeg,image/png,image/webp" required /></label>
          <label className="flex flex-col gap-1 text-sm">Valable jusqu&apos;au<input className="bo-champ" type="date" name="expireLe" required /></label>
          <button className="bo-bouton min-h-9" disabled={occupe}>Enregistrer</button>
        </form>
      </Section>

      {(statut === "EN_ATTENTE" || statut === "REFUSE") && (
        <Section titre="Valider le dossier">
          {manque.length > 0 && <p className="text-sm text-[var(--warning)]">Il manque : {manque.join(", ")}.</p>}
          <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); void agir({ action: "valider", secteurId, taux: part }, "Licencié validé."); }}>
            {choixSecteur}{choixPart}
            <button className={BOUTON} disabled={occupe || manque.length > 0 || !secteurId}>Valider et envoyer l&apos;accès</button>
          </form>
        </Section>
      )}

      {(statut === "ACTIF" || statut === "SUSPENDU") && (
        <Section titre="Licence">
          <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); void agir({ action: "taux", taux: part }, "Part enregistrée, pour les prochains paiements."); }}>
            {choixPart}<button className="bo-bouton min-h-9" disabled={occupe}>Enregistrer</button>
          </form>
          {statut === "ACTIF" && sansSecteur && (
            <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); void agir({ action: "confier", secteurId }, "Secteur confié."); }}>
              {choixSecteur}<button className="bo-bouton min-h-9" disabled={occupe || !secteurId}>Confier</button>
            </form>
          )}
        </Section>
      )}

      <div className="flex flex-wrap items-center gap-3">
        {statut === "ACTIF" && !acces && <button type="button" className="bo-bouton" disabled={occupe} onClick={() => void agir({ action: "acces" }, "Nouveau lien créé.")}>Renvoyer l&apos;accès</button>}
        {statut === "SUSPENDU" && <button type="button" className={BOUTON} disabled={occupe} onClick={() => void agir({ action: "reactiver" }, "Compte réactivé.")}>Réactiver</button>}
        {arme ? (
          <span className="flex flex-wrap items-center gap-2 text-sm">
            {arme === "suspendre" ? "Son secteur se ferme aussitôt aux réservations." : "Le dossier sera classé comme refusé."}
            <button type="button" className="bo-bouton text-[var(--danger)]" disabled={occupe} onClick={() => void agir({ action: arme }, arme === "suspendre" ? "Compte suspendu." : "Dossier refusé.")}>Confirmer</button>
            <button type="button" className="bo-bouton" onClick={() => setArme(null)}>Annuler</button>
          </span>
        ) : (
          <>
            {statut === "ACTIF" && <button type="button" className="bo-bouton text-[var(--danger)]" onClick={() => setArme("suspendre")}>Suspendre le compte</button>}
            {statut === "EN_ATTENTE" && <button type="button" className="bo-bouton text-[var(--danger)]" onClick={() => setArme("refuser")}>Refuser</button>}
          </>
        )}
      </div>
      {message && (
        <div role="status" className={`text-sm ${message.ok ? "text-[var(--success)]" : "text-[var(--danger)]"}`}>
          <p>{message.texte}</p>
          {message.lien && <input className="bo-champ mt-2 w-full" readOnly value={message.lien} onFocus={(e) => e.target.select()} aria-label="Lien d'accès" />}
        </div>
      )}
    </div>
  );
}
