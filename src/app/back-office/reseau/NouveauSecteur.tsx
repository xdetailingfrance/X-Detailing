"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { BOUTON, envoyer } from "./envoyer";

export default function NouveauSecteur() {
  const router = useRouter();
  const [nom, setNom] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [occupe, setOccupe] = useState(false);
  return (
    <form
      className="flex flex-wrap items-end gap-3"
      onSubmit={async (e) => {
        e.preventDefault();
        setOccupe(true);
        const r = await envoyer<{ id: string }>("/api/reseau/secteurs", "POST", { nom });
        if ("valeur" in r) return router.push(`/back-office/reseau/${r.valeur.id}`);
        setErreur(r.erreur);
        setOccupe(false);
      }}
    >
      <label className="flex flex-col gap-1 text-sm">
        Nom du secteur
        <input className="bo-champ" value={nom} onChange={(e) => setNom(e.target.value)} placeholder="Toulouse Ouest" required />
      </label>
      <button className={BOUTON} disabled={occupe || !nom.trim()}>Créer et choisir les communes</button>
      {erreur && <p role="alert" className="w-full text-sm text-[var(--danger)]">{erreur}</p>}
    </form>
  );
}
