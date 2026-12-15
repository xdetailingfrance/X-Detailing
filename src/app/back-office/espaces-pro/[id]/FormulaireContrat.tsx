"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { DUREES_ENGAGEMENT, POURCENTAGES_ANNULATION, finDEngagement, type StatutContrat } from "@/lib/pro";

/*
 * Poser ou remplacer un contrat.
 *
 * Toujours une nouvelle version, jamais une modification en place :
 * l'ancienne reste lisible, et les rendez-vous déjà pris continuent de
 * pointer dessus — donc de porter le prix auquel ils ont été acceptés.
 *
 * Les valeurs par défaut sont celles de la maison. Elles se changent ici,
 * client par client, et nulle part ailleurs.
 */

type Pack = { id: string; nom: string };

type LigneGrille = { packId: string; categorie: string; prixHt: string; dureeMinutes: string };

const CATEGORIES = [
  ["", "Tous gabarits"],
  ["CITADINE", "Citadine"],
  ["BERLINE", "Berline"],
  ["SUV", "SUV / 4×4"],
  ["MONOSPACE", "Monospace"],
  ["UTILITAIRE", "Utilitaire"],
];

const STATUTS: [StatutContrat, string][] = [
  ["BROUILLON", "Brouillon — ne permet pas de réserver"],
  ["EN_TEST", "Période de test — permet de réserver"],
  ["ENVOYE", "Envoyé au client"],
  ["ACTIF", "Actif — permet de réserver"],
];

export default function FormulaireContrat({
  entrepriseId,
  contratActuel,
  packs,
}: {
  entrepriseId: string;
  contratActuel: { dureeMois: number | null; echeanceJours: number; tauxTva: number } | null;
  packs: Pack[];
}) {
  const router = useRouter();
  const [ouvert, setOuvert] = useState(!contratActuel);
  const [dateDebut, setDateDebut] = useState(() => new Date().toISOString().slice(0, 10));
  const [dureeMois, setDureeMois] = useState<string>(String(contratActuel?.dureeMois ?? 12));
  const [statut, setStatut] = useState<StatutContrat>("EN_TEST");
  const [modeValidation, setModeValidation] = useState("AUTOMATIQUE");
  const [delaiMinHeures, setDelaiMinHeures] = useState("24");
  const [horizonJours, setHorizonJours] = useState("21");
  const [annulationGratuiteHeures, setAnnulationGratuiteHeures] = useState("12");
  const [annulationPourcent, setAnnulationPourcent] = useState("0");
  const [echeanceJours, setEcheanceJours] = useState(String(contratActuel?.echeanceJours ?? 30));
  const [tauxTva, setTauxTva] = useState(String(Math.round((contratActuel?.tauxTva ?? 0.2) * 100)));
  const [remiseDureePourcent, setRemiseDureePourcent] = useState("0");
  const [tamponTrajetMinutes, setTamponTrajetMinutes] = useState("0");
  const [volumeMensuel, setVolumeMensuel] = useState("");
  const [tacitReconduction, setTacitReconduction] = useState(true);
  const [preavisJours, setPreavisJours] = useState("30");
  const [exclusivite, setExclusivite] = useState(false);
  const [perimetreExclusivite, setPerimetreExclusivite] = useState("");
  const [clauseExclusivite, setClauseExclusivite] = useState("");
  const [confidentialiteMois, setConfidentialiteMois] = useState("24");
  const [nonSollicitationMois, setNonSollicitationMois] = useState("12");
  const [penaliteForfaitaire, setPenaliteForfaitaire] = useState("");
  const [finTest, setFinTest] = useState("");
  const [grille, setGrille] = useState<LigneGrille[]>([
    { packId: packs[0]?.id ?? "", categorie: "", prixHt: "", dureeMinutes: "120" },
  ]);
  const [message, setMessage] = useState<string | null>(null);
  const [occupe, setOccupe] = useState(false);

  const duree = dureeMois === "" ? null : Number(dureeMois);
  const fin = finDEngagement(new Date(`${dateDebut}T00:00:00.000Z`), duree);

  function majLigne(index: number, champ: keyof LigneGrille, valeur: string) {
    setGrille((lignes) => lignes.map((l, i) => (i === index ? { ...l, [champ]: valeur } : l)));
  }

  async function enregistrer() {
    if (occupe) return;
    setOccupe(true);
    setMessage(null);

    const reponse = await fetch("/api/contrats", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        entrepriseId,
        dateDebut,
        dureeMois: duree,
        tacitReconduction,
        preavisJours: Number(preavisJours),
        exclusivite,
        perimetreExclusivite: perimetreExclusivite || null,
        clauseExclusivite: clauseExclusivite || null,
        remiseDureePourcent: Number(remiseDureePourcent),
        finTest: finTest || null,
        modeValidation,
        delaiMinHeures: Number(delaiMinHeures),
        horizonJours: Number(horizonJours),
        annulationGratuiteHeures: Number(annulationGratuiteHeures),
        annulationPourcent: Number(annulationPourcent),
        releveMensuel: true,
        echeanceJours: Number(echeanceJours),
        tauxTva: Number(tauxTva) / 100,
        volumeMensuel: volumeMensuel ? Number(volumeMensuel) : null,
        tamponTrajetMinutes: Number(tamponTrajetMinutes),
        confidentialiteMois: Number(confidentialiteMois),
        nonSollicitationMois: Number(nonSollicitationMois),
        penaliteForfaitaire: penaliteForfaitaire || null,
        statut,
      }),
    });
    const contrat = await reponse.json().catch(() => null);
    if (!reponse.ok) {
      setMessage(contrat?.error ?? "Création impossible.");
      setOccupe(false);
      return;
    }

    // La grille suit, dans la foulée : un contrat sans prix ne sert à rien.
    const lignes = grille
      .filter((l) => l.packId && Number(l.prixHt) > 0 && Number(l.dureeMinutes) > 0)
      .map((l) => ({
        packId: l.packId,
        categorie: l.categorie || null,
        prixHt: Number(l.prixHt),
        dureeMinutes: Number(l.dureeMinutes),
      }));
    if (lignes.length > 0) {
      const grilleReponse = await fetch(`/api/contrats/${contrat.id}/grille`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tarifs: lignes }),
      });
      if (!grilleReponse.ok) {
        const erreur = await grilleReponse.json().catch(() => null);
        setMessage(`Contrat créé, mais la grille a échoué : ${erreur?.error ?? "erreur inconnue"}`);
        setOccupe(false);
        router.refresh();
        return;
      }
    }

    setOccupe(false);
    setOuvert(false);
    router.refresh();
  }

  if (!ouvert) {
    return (
      <button type="button" onClick={() => setOuvert(true)} className="bo-bouton w-fit">
        Nouvelle version du contrat
      </button>
    );
  }

  return (
    <div className="bo-panneau flex flex-col gap-5 rounded-2xl p-4 md:p-5">
      <p className="text-xs text-[var(--muted)]">
        Une nouvelle version remplace la précédente pour les réservations à venir. Les rendez-vous déjà posés gardent
        leur prix.
      </p>

      <div className="grid gap-3 sm:grid-cols-3">
        <label className="flex flex-col gap-1 text-sm">
          Début
          <input type="date" className="bo-champ" value={dateDebut} onChange={(e) => setDateDebut(e.target.value)} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Engagement
          <select className="bo-champ" value={dureeMois} onChange={(e) => setDureeMois(e.target.value)}>
            <option value="">Sans engagement</option>
            {DUREES_ENGAGEMENT.map((m) => (
              <option key={m} value={m}>
                {m} mois
              </option>
            ))}
          </select>
          {fin && (
            <span className="text-xs text-[var(--muted)]">
              Fin le {new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "UTC" }).format(fin)}
            </span>
          )}
        </label>
        <label className="flex flex-col gap-1 text-sm">
          État
          <select className="bo-champ" value={statut} onChange={(e) => setStatut(e.target.value as StatutContrat)}>
            {STATUTS.map(([valeur, libelle]) => (
              <option key={valeur} value={valeur}>
                {libelle}
              </option>
            ))}
          </select>
        </label>
      </div>

      {statut === "EN_TEST" && (
        <label className="flex flex-col gap-1 text-sm sm:w-64">
          Fin de la période de test
          <input type="date" className="bo-champ" value={finTest} onChange={(e) => setFinTest(e.target.value)} />
          <span className="text-xs text-[var(--muted)]">
            Un bandeau discret l&apos;indiquera dans son espace, avec un bouton pour passer sous contrat.
          </span>
        </label>
      )}

      <div className="grid gap-3 sm:grid-cols-3">
        <label className="flex flex-col gap-1 text-sm">
          Validation des réservations
          <select className="bo-champ" value={modeValidation} onChange={(e) => setModeValidation(e.target.value)}>
            <option value="AUTOMATIQUE">Automatique</option>
            <option value="MANUELLE">Manuelle</option>
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Délai minimum (heures)
          <input
            type="number"
            className="bo-champ tabular-nums"
            value={delaiMinHeures}
            onChange={(e) => setDelaiMinHeures(e.target.value)}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Horizon (jours)
          <input
            type="number"
            className="bo-champ tabular-nums"
            value={horizonJours}
            onChange={(e) => setHorizonJours(e.target.value)}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Annulation gratuite jusqu&apos;à (heures)
          <input
            type="number"
            className="bo-champ tabular-nums"
            value={annulationGratuiteHeures}
            onChange={(e) => setAnnulationGratuiteHeures(e.target.value)}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Puis facturé
          <select
            className="bo-champ"
            value={annulationPourcent}
            onChange={(e) => setAnnulationPourcent(e.target.value)}
          >
            {POURCENTAGES_ANNULATION.map((p) => (
              <option key={p} value={p}>
                {p} %
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Temps de route entre deux adresses (min)
          <input
            type="number"
            className="bo-champ tabular-nums"
            value={tamponTrajetMinutes}
            onChange={(e) => setTamponTrajetMinutes(e.target.value)}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Échéance de règlement (jours)
          <input
            type="number"
            className="bo-champ tabular-nums"
            value={echeanceJours}
            onChange={(e) => setEcheanceJours(e.target.value)}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          TVA (%)
          <input
            type="number"
            className="bo-champ tabular-nums"
            value={tauxTva}
            onChange={(e) => setTauxTva(e.target.value)}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Remise de durée (%)
          <input
            type="number"
            className="bo-champ tabular-nums"
            value={remiseDureePourcent}
            onChange={(e) => setRemiseDureePourcent(e.target.value)}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Volume mensuel attendu
          <input
            type="number"
            className="bo-champ tabular-nums"
            value={volumeMensuel}
            onChange={(e) => setVolumeMensuel(e.target.value)}
            placeholder="facultatif"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Préavis (jours)
          <input
            type="number"
            className="bo-champ tabular-nums"
            value={preavisJours}
            onChange={(e) => setPreavisJours(e.target.value)}
          />
        </label>
        <label className="mt-6 flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={tacitReconduction}
            onChange={(e) => setTacitReconduction(e.target.checked)}
          />
          Reconduction tacite
        </label>
      </div>

      {duree !== null && (
        <div className="flex flex-col gap-3 border-t border-[var(--border)] pt-4">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={exclusivite} onChange={(e) => setExclusivite(e.target.checked)} />
            Clause d&apos;exclusivité
          </label>
          {exclusivite && (
            <>
              <label className="flex flex-col gap-1 text-sm">
                Périmètre
                <input
                  className="bo-champ"
                  value={perimetreExclusivite}
                  onChange={(e) => setPerimetreExclusivite(e.target.value)}
                  placeholder="Tous véhicules, véhicules d'occasion, un site donné…"
                />
              </label>
              <label className="flex flex-col gap-1 text-sm">
                Texte de la clause
                <textarea
                  className="bo-champ min-h-24"
                  value={clauseExclusivite}
                  onChange={(e) => setClauseExclusivite(e.target.value)}
                  placeholder="À faire rédiger ou relire par un avocat avant signature."
                />
                <span className="text-xs text-[var(--warning)]">
                  Aucun texte n&apos;est proposé par défaut : une clause d&apos;exclusivité engage, elle se fait relire.
                </span>
              </label>
            </>
          )}
        </div>
      )}

      <div className="flex flex-col gap-3 border-t border-[var(--border)] pt-4">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--muted)]">
          Clauses de protection
        </p>
        <p className="text-xs text-[var(--warning)]">
          Le contrat porte des clauses de non-contournement, de non-sollicitation, de confidentialité, de
          résiliation et de pénalités. Leur texte est figé sur le contrat au moment où vous l&apos;établissez.
          Il n&apos;a pas été relu par un avocat : faites-le avant la première signature.
        </p>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="flex flex-col gap-1 text-sm">
            Confidentialité, après le terme
            <div className="flex items-center gap-2">
              <input
                className="bo-champ"
                type="number"
                min={0}
                value={confidentialiteMois}
                onChange={(e) => setConfidentialiteMois(e.target.value)}
              />
              <span className="text-xs text-[var(--muted)]">mois</span>
            </div>
          </label>
          <label className="flex flex-col gap-1 text-sm">
            Non-sollicitation, après le terme
            <div className="flex items-center gap-2">
              <input
                className="bo-champ"
                type="number"
                min={0}
                value={nonSollicitationMois}
                onChange={(e) => setNonSollicitationMois(e.target.value)}
              />
              <span className="text-xs text-[var(--muted)]">mois</span>
            </div>
          </label>
          <label className="flex flex-col gap-1 text-sm">
            Pénalité par manquement
            <div className="flex items-center gap-2">
              <input
                className="bo-champ"
                type="number"
                min={0}
                step={100}
                value={penaliteForfaitaire}
                onChange={(e) => setPenaliteForfaitaire(e.target.value)}
                placeholder="aucune"
              />
              <span className="text-xs text-[var(--muted)]">€ HT</span>
            </div>
            <span className="text-xs text-[var(--muted)]">
              Un juge peut la réduire si elle est manifestement excessive.
            </span>
          </label>
        </div>
      </div>

      <div className="flex flex-col gap-3 border-t border-[var(--border)] pt-4">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--muted)]">Grille de prix HT</p>
        {grille.map((ligne, index) => (
          <div key={index} className="grid gap-2 sm:grid-cols-[2fr_1.5fr_1fr_1fr_auto] sm:items-end">
            <label className="flex flex-col gap-1 text-xs">
              Prestation
              <select
                className="bo-champ"
                value={ligne.packId}
                onChange={(e) => majLigne(index, "packId", e.target.value)}
              >
                {packs.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nom}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs">
              Gabarit
              <select
                className="bo-champ"
                value={ligne.categorie}
                onChange={(e) => majLigne(index, "categorie", e.target.value)}
              >
                {CATEGORIES.map(([valeur, libelle]) => (
                  <option key={valeur} value={valeur}>
                    {libelle}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs">
              Prix HT
              <input
                type="number"
                step="0.01"
                className="bo-champ tabular-nums"
                value={ligne.prixHt}
                onChange={(e) => majLigne(index, "prixHt", e.target.value)}
              />
            </label>
            <label className="flex flex-col gap-1 text-xs">
              Durée (min)
              <input
                type="number"
                className="bo-champ tabular-nums"
                value={ligne.dureeMinutes}
                onChange={(e) => majLigne(index, "dureeMinutes", e.target.value)}
              />
            </label>
            <button
              type="button"
              onClick={() => setGrille((lignes) => lignes.filter((_, i) => i !== index))}
              className="bo-bouton"
              aria-label="Retirer cette ligne"
            >
              ×
            </button>
          </div>
        ))}
        <button
          type="button"
          onClick={() =>
            setGrille((lignes) => [
              ...lignes,
              { packId: packs[0]?.id ?? "", categorie: "", prixHt: "", dureeMinutes: "120" },
            ])
          }
          className="bo-bouton w-fit"
        >
          Ajouter une ligne
        </button>
      </div>

      {message && <p className="text-sm text-[var(--danger)]">{message}</p>}

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={enregistrer}
          disabled={occupe}
          className="rounded-full bg-[var(--accent-2)] px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-40"
        >
          {occupe ? "Enregistrement…" : "Enregistrer le contrat"}
        </button>
        {contratActuel && (
          <button type="button" onClick={() => setOuvert(false)} className="bo-bouton">
            Annuler
          </button>
        )}
      </div>
    </div>
  );
}
