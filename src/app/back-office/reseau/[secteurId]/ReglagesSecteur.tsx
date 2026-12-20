"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { BOUTON, envoyer } from "../envoyer";

export default function ReglagesSecteur({ id, nom: nomActuel, kmOfferts, prixKm, confie }: { id: string; nom: string; kmOfferts: number; prixKm: number | null; confie: boolean }) {
  const router = useRouter();
  const [nom, setNom] = useState(nomActuel);
  const [offerts, setOfferts] = useState(String(kmOfferts));
  const [prix, setPrix] = useState(prixKm === null ? "" : String(prixKm).replace(".", ","));
  const [message, setMessage] = useState<{ ok: boolean; texte: string } | null>(null);
  const [arme, setArme] = useState(false);

  async function agir(methode: string, corps: object | undefined, fait: string) {
    const r = await envoyer(`/api/reseau/secteurs/${id}`, methode, corps);
    setMessage("erreur" in r ? { ok: false, texte: r.erreur } : { ok: true, texte: fait });
    setArme(false);
    if ("valeur" in r) {
      if (methode === "DELETE") router.push("/back-office/reseau");
      router.refresh();
    }
  }
  return (
    <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); void agir("PATCH", { nom, kmOfferts: offerts, prixKm: prix }, "Enregistré."); }}>
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-sm">Nom<input className="bo-champ" value={nom} onChange={(e) => setNom(e.target.value)} required /></label>
        <label className="flex flex-col gap-1 text-sm">Kilomètres offerts<input className="bo-champ w-32" inputMode="decimal" value={offerts} onChange={(e) => setOfferts(e.target.value)} required /></label>
        <label className="flex flex-col gap-1 text-sm">Puis, par km (€)<input className="bo-champ w-32" inputMode="decimal" value={prix} onChange={(e) => setPrix(e.target.value)} required /></label>
        <button className={BOUTON}>Enregistrer</button>
      </div>
      <p className="text-xs text-[var(--muted)]">La distance se compte depuis l&apos;adresse du licencié, par la route. Le secteur reste fermé tant que le prix au kilomètre n&apos;est pas réglé ; 0 rend le déplacement gratuit.</p>
      <div>
        {arme ? (
          <span className="flex flex-wrap items-center gap-2 text-sm">
            {confie ? "Reprendre ce secteur à son licencié ? Ses lavages déjà acceptés lui restent." : "Supprimer ce secteur ?"}
            <button type="button" className="bo-bouton text-[var(--danger)]" onClick={() => void (confie ? agir("PATCH", { reprendre: true }, "Secteur rouvert.") : agir("DELETE", undefined, "Supprimé."))}>Confirmer</button>
            <button type="button" className="bo-bouton" onClick={() => setArme(false)}>Annuler</button>
          </span>
        ) : (
          <button type="button" className="text-sm text-[var(--muted)] underline" onClick={() => setArme(true)}>{confie ? "Reprendre le secteur" : "Supprimer le secteur"}</button>
        )}
      </div>
      {message && <p role="status" className={`text-sm ${message.ok ? "text-[var(--success)]" : "text-[var(--danger)]"}`}>{message.texte}</p>}
    </form>
  );
}
