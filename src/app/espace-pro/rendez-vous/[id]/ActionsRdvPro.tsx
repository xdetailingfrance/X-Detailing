"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Carte } from "@/components/pro/ui";

/**
 * Déplacer ou annuler, dans les limites du contrat.
 *
 * Au-delà du délai, le bouton change de nature : il ne promet plus de
 * déplacer mais de demander. Mieux vaut un bouton honnête qu'un refus du
 * serveur après coup.
 */
export default function ActionsRdvPro({
  id,
  deplacable,
  penalitePourcent,
  delaiHeures,
}: {
  id: string;
  deplacable: boolean;
  penalitePourcent: number;
  delaiHeures: number;
}) {
  const router = useRouter();
  const [jour, setJour] = useState("");
  const [heure, setHeure] = useState("");
  const [creneaux, setCreneaux] = useState<string[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [occupe, setOccupe] = useState(false);

  async function chargerCreneaux(nouveauJour: string) {
    setJour(nouveauJour);
    setHeure("");
    setCreneaux([]);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(nouveauJour)) return;
    const reponse = await fetch(`/api/pro/disponibilites?jour=${nouveauJour}`);
    const donnees = await reponse.json().catch(() => null);
    setCreneaux(Array.isArray(donnees?.creneaux) ? donnees.creneaux : []);
  }

  async function deplacer() {
    if (!jour || !heure || occupe) return;
    setOccupe(true);
    setMessage(null);
    const reponse = await fetch(`/api/pro/reservations/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jour, heure }),
    });
    const donnees = await reponse.json().catch(() => null);
    setOccupe(false);
    if (!reponse.ok) {
      setMessage(donnees?.error ?? "Déplacement impossible.");
      return;
    }
    router.refresh();
  }

  async function annuler() {
    if (occupe) return;
    const confirmation = window.confirm(
      penalitePourcent > 0
        ? `L'annulation à moins de ${delaiHeures} h entraîne une facturation de ${penalitePourcent} % prévue au contrat. Confirmer ?`
        : "Annuler ce rendez-vous ?"
    );
    if (!confirmation) return;
    setOccupe(true);
    const reponse = await fetch(`/api/pro/reservations/${id}`, { method: "DELETE" });
    setOccupe(false);
    if (!reponse.ok) {
      const donnees = await reponse.json().catch(() => null);
      setMessage(donnees?.error ?? "Annulation impossible.");
      return;
    }
    router.push("/espace-pro/rendez-vous");
    router.refresh();
  }

  if (!deplacable) {
    return (
      <Carte className="flex flex-col gap-3 text-sm text-[var(--muted)]">
        <p>
          Le délai de modification prévu au contrat est dépassé. Appelez-nous : nous décalerons avec vous ce qui peut
          l&apos;être.
        </p>
        <a href="tel:+33649368328" className="bo-bouton w-fit">
          Demander une modification
        </a>
      </Carte>
    );
  }

  return (
    <Carte className="flex flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <label className="flex flex-col gap-1 text-sm">
          Nouveau jour
          <input type="date" className="bo-champ" value={jour} onChange={(e) => chargerCreneaux(e.target.value)} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Nouvelle heure
          <select className="bo-champ" value={heure} onChange={(e) => setHeure(e.target.value)} disabled={creneaux.length === 0}>
            <option value="">{creneaux.length === 0 ? "Aucun créneau libre" : "Choisir"}</option>
            {creneaux.map((h) => (
              <option key={h} value={h}>
                {h}
              </option>
            ))}
          </select>
        </label>
        <button type="button" onClick={deplacer} disabled={!jour || !heure || occupe} className="bo-bouton disabled:opacity-40">
          Déplacer
        </button>
      </div>

      {message && <p className="text-sm text-[var(--danger)]">{message}</p>}

      <div className="flex items-center justify-between gap-3 border-t border-[var(--border)] pt-4">
        <p className="text-xs text-[var(--muted)]">
          {penalitePourcent > 0
            ? `Annulation facturée ${penalitePourcent} % à moins de ${delaiHeures} h.`
            : "Annulation sans frais."}
        </p>
        <button type="button" onClick={annuler} disabled={occupe} className="bo-bouton border-[var(--danger)]/40 text-[var(--danger)]">
          Annuler le rendez-vous
        </button>
      </div>
    </Carte>
  );
}
