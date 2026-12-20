"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { euros, normaliserPlaque, plaqueFrancaise, ventilerHt, prixApresRemiseDuree } from "@/lib/pro";
import type { CategorieVehicule } from "@/lib/types";
import { Carte, Prix, Rubrique } from "@/components/pro/ui";

/*
 * Réserver en moins de trente secondes.
 *
 * Le prix affiché ici est calculé avec les mêmes règles pures que le
 * serveur, à partir de la grille qu'il a envoyée. Il n'est jamais renvoyé
 * dans la requête : le serveur le recalcule. Si les deux divergeaient, ce
 * serait la grille, pas le navigateur, qui aurait raison.
 */

export type Tarif = {
  packId: string;
  packNom: string;
  categorie: CategorieVehicule | null;
  prixHt: number;
  dureeMinutes: number;
};

export type Site = { id: string; libelle: string | null; adresse: string; ville: string; contactSurPlace: string | null };

export type VehiculeConnu = { immatriculation: string; modele: string | null; categorie: CategorieVehicule };

const CATEGORIES: { valeur: CategorieVehicule; libelle: string }[] = [
  { valeur: "CITADINE", libelle: "Citadine" },
  { valeur: "BERLINE", libelle: "Berline" },
  { valeur: "SUV", libelle: "SUV / 4×4" },
  { valeur: "MONOSPACE", libelle: "Monospace" },
  { valeur: "UTILITAIRE", libelle: "Utilitaire" },
];

const JOURS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];

function joursDeLaSemaine(depart: string, nombre = 14) {
  const base = new Date(`${depart}T12:00:00.000Z`);
  return Array.from({ length: nombre }, (_, i) => {
    const d = new Date(base.getTime() + i * 86400000);
    const jour = d.toISOString().slice(0, 10);
    return { jour, libelle: `${JOURS[d.getUTCDay()]} ${d.getUTCDate()}` };
  });
}

export default function FormulaireReservation({
  tarifs,
  sites,
  vehicules,
  tauxTva,
  remiseDureePourcent,
  premierJour,
}: {
  tarifs: Tarif[];
  sites: Site[];
  vehicules: VehiculeConnu[];
  tauxTva: number;
  remiseDureePourcent: number;
  premierJour: string;
}) {
  const router = useRouter();
  const jours = useMemo(() => joursDeLaSemaine(premierJour), [premierJour]);

  const [categorie, setCategorie] = useState<CategorieVehicule>("BERLINE");
  const [packId, setPackId] = useState(tarifs[0]?.packId ?? "");
  const [jour, setJour] = useState(jours[0]?.jour ?? "");
  const [heure, setHeure] = useState("");
  /*
   * Les créneaux sont mémorisés AVEC la demande qui les a produits.
   *
   * Sans cette clé, une réponse lente pour hier s'afficherait sur
   * aujourd'hui : on lirait « libre » un créneau qui ne l'est pas. Tant que
   * la clé ne correspond pas, la liste est considérée en cours de lecture.
   */
  const [reponse, setReponse] = useState<{ cle: string; creneaux: string[] } | null>(null);
  const [plaque, setPlaque] = useState("");
  const [modele, setModele] = useState("");
  const [couleur, setCouleur] = useState("");
  const [siteId, setSiteId] = useState(sites[0]?.id ?? "");
  const [pretPour, setPretPour] = useState("");
  const [contactSurPlace, setContactSurPlace] = useState("");
  const [emplacementCles, setEmplacementCles] = useState("");
  const [commentaire, setCommentaire] = useState("");
  /*
   * Les véhicules suivants, quand une concession en confie plusieurs d'un
   * coup. Ils se posent sur les créneaux libres qui suivent celui choisi :
   * personne ne veut remplir cinq fois le même formulaire pour une même
   * tournée, au même endroit, avec le même contact.
   */
  const [suivants, setSuivants] = useState<{ plaque: string; modele: string }[]>([]);
  const [erreur, setErreur] = useState<string | null>(null);
  const [partiel, setPartiel] = useState<string[] | null>(null);
  const [envoi, setEnvoi] = useState(false);

  // La grille peut donner un prix par catégorie : on prend la ligne la plus
  // précise, exactement comme le serveur.
  const tarif = useMemo(() => {
    const lignes = tarifs.filter((t) => t.packId === packId);
    return lignes.find((t) => t.categorie === categorie) ?? lignes.find((t) => t.categorie === null) ?? null;
  }, [tarifs, packId, categorie]);

  const prix = tarif ? ventilerHt(prixApresRemiseDuree(tarif.prixHt, remiseDureePourcent), tauxTva) : null;

  const cle = `${jour}|${packId}|${categorie}`;
  const chargement = reponse?.cle !== cle;
  const creneaux = chargement ? [] : (reponse?.creneaux ?? []);
  // Le créneau choisi n'est retenu que s'il figure encore parmi les libres.
  const heureChoisie = creneaux.includes(heure) ? heure : "";

  // Les créneaux viennent du serveur, qui ne renvoie que ce qui est libre.
  useEffect(() => {
    if (!jour || !packId) return;
    let annule = false;
    const url = `/api/pro/disponibilites?jour=${jour}&packId=${packId}&categorie=${categorie}&site=${siteId}`;
    fetch(url)
      .then((r) => r.json())
      .then((d) => {
        if (!annule) setReponse({ cle, creneaux: Array.isArray(d.creneaux) ? d.creneaux : [] });
      })
      .catch(() => {
        if (!annule) setReponse({ cle, creneaux: [] });
      });
    return () => {
      annule = true;
    };
  }, [jour, packId, categorie, cle]);

  // Un véhicule déjà venu se reconnaît à sa plaque : son modèle et sa
  // catégorie reviennent tout seuls.
  function majPlaque(valeur: string) {
    const normalisee = normaliserPlaque(valeur);
    setPlaque(normalisee);
    const connu = vehicules.find((v) => v.immatriculation === normalisee);
    if (connu) {
      if (connu.modele) setModele(connu.modele);
      setCategorie(connu.categorie);
    }
  }

  function majSite(valeur: string) {
    setSiteId(valeur);
    const site = sites.find((s) => s.id === valeur);
    if (site?.contactSurPlace && !contactSurPlace) setContactSurPlace(site.contactSurPlace);
  }

  const complet = jour && heureChoisie && packId && plaque.length >= 4 && siteId;

  // Le premier véhicule en tête, puis ceux dont la plaque est renseignée.
  const flotte = [
    { plaque, modele: modele || null },
    ...suivants.filter((v) => v.plaque.length >= 4).map((v) => ({ plaque: v.plaque, modele: v.modele || null })),
  ];

  async function envoyer() {
    if (!complet || envoi) return;
    setEnvoi(true);
    setErreur(null);
    setPartiel(null);
    const reponse = await fetch("/api/pro/reservations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jour,
        heure: heureChoisie,
        packId,
        categorie,
        plaque,
        modele: modele || null,
        couleur: couleur || null,
        ...(flotte.length > 1 ? { vehicules: flotte } : {}),
        siteId,
        pretPour: pretPour || null,
        contactSurPlace: contactSurPlace || null,
        emplacementCles: emplacementCles || null,
        commentaire: commentaire || null,
      }),
    });
    const donnees = await reponse.json().catch(() => null);
    if (reponse.ok && Array.isArray(donnees?.refus) && donnees.refus.length > 0) {
      /*
       * Posés en partie : on le dit au lieu de rediriger comme si tout
       * était passé. Une concession qui croit avoir déposé cinq voitures et
       * n'en voit que trois au planning perd sa journée.
       */
      setPartiel(donnees.refus.map((r: { plaque?: string; erreur?: string }) => `${r.plaque ?? ""} — ${r.erreur ?? "sans créneau"}`));
      setEnvoi(false);
      router.refresh();
      return;
    }
    if (!reponse.ok) {
      setErreur(donnees?.error ?? "La réservation n'a pas pu être enregistrée.");
      setEnvoi(false);
      // Le créneau vient peut-être d'être pris : il disparaît de la liste.
      setReponse((r) => (r ? { ...r, creneaux: r.creneaux.filter((h) => h !== heure) } : r));
      setHeure("");
      return;
    }
    router.push("/espace-pro/rendez-vous");
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-8">
      <Rubrique titre="1 · Le créneau" aide={chargement ? "Recherche…" : `${creneaux.length} libre(s)`}>
        <Carte>
          <div className="flex gap-2 overflow-x-auto pb-2">
            {jours.map((j) => (
              <button
                key={j.jour}
                type="button"
                onClick={() => setJour(j.jour)}
                className={`shrink-0 rounded-xl border px-3 py-2 text-xs capitalize transition-colors ${
                  jour === j.jour
                    ? "border-[var(--accent)] bg-[var(--surface-2)] text-[var(--accent-clair)]"
                    : "border-[var(--border)] text-[var(--muted)] hover:border-[var(--accent)]/50"
                }`}
              >
                {j.libelle}
              </button>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            {chargement ? (
              <p className="text-sm text-[var(--muted)]">Lecture des disponibilités…</p>
            ) : creneaux.length === 0 ? (
              <p className="text-sm text-[var(--muted)]">
                Aucun départ libre ce jour-là. Essayez un autre jour — les créneaux occupés ne sont pas détaillés.
              </p>
            ) : (
              creneaux.map((h) => (
                <button
                  key={h}
                  type="button"
                  onClick={() => setHeure(h)}
                  className={`rounded-xl border px-4 py-2 text-sm tabular-nums transition-colors ${
                    heureChoisie === h
                      ? "border-[var(--accent)] bg-[var(--accent-2)]/30 text-[var(--accent-clair)]"
                      : "border-[var(--border)] hover:border-[var(--accent)]/60"
                  }`}
                >
                  {h}
                </button>
              ))
            )}
          </div>
        </Carte>
      </Rubrique>

      <Rubrique titre="2 · Le véhicule">
        <Carte className="flex flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-sm">
              Plaque d&apos;immatriculation
              <input
                className="bo-champ uppercase tabular-nums"
                value={plaque}
                onChange={(e) => majPlaque(e.target.value)}
                placeholder="AA-123-AA"
                autoCapitalize="characters"
                spellCheck={false}
              />
              {plaque.length >= 4 && !plaqueFrancaise(plaque) && (
                <span className="text-xs text-[var(--muted)]">
                  Format inhabituel — conservé tel quel, il figurera ainsi sur la facture.
                </span>
              )}
            </label>
            <label className="flex flex-col gap-1 text-sm">
              Modèle
              <input
                className="bo-champ"
                value={modele}
                onChange={(e) => setModele(e.target.value)}
                placeholder="Nissan Juke"
              />
            </label>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-sm">
              Gabarit
              <select className="bo-champ" value={categorie} onChange={(e) => setCategorie(e.target.value as CategorieVehicule)}>
                {CATEGORIES.map((c) => (
                  <option key={c.valeur} value={c.valeur}>
                    {c.libelle}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-sm">
              Couleur <span className="text-xs text-[var(--muted)]">(facultatif)</span>
              <input className="bo-champ" value={couleur} onChange={(e) => setCouleur(e.target.value)} />
            </label>
          </div>

          {/* Plusieurs véhicules d'un coup : le créneau choisi pour le
              premier, puis les créneaux libres suivants pour les autres. */}
          {suivants.length > 0 && (
            <div className="flex flex-col gap-3 border-t border-[var(--border)] pt-4">
              {suivants.map((v, index) => (
                <div key={index} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
                  <label className="flex flex-col gap-1 text-sm">
                    Plaque du véhicule {index + 2}
                    <input
                      className="bo-champ uppercase tabular-nums"
                      value={v.plaque}
                      onChange={(e) =>
                        setSuivants((liste) =>
                          liste.map((x, i) =>
                            i === index ? { ...x, plaque: normaliserPlaque(e.target.value) } : x
                          )
                        )
                      }
                      placeholder="AA-123-AA"
                      autoCapitalize="characters"
                      spellCheck={false}
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-sm">
                    Modèle
                    <input
                      className="bo-champ"
                      value={v.modele}
                      onChange={(e) =>
                        setSuivants((liste) => liste.map((x, i) => (i === index ? { ...x, modele: e.target.value } : x)))
                      }
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => setSuivants((liste) => liste.filter((_, i) => i !== index))}
                    className="rounded-xl border border-[var(--border)] px-3 py-2 text-sm text-[var(--muted)] transition-colors hover:border-[var(--danger)]/50 hover:text-[var(--danger)]"
                    aria-label={`Retirer le véhicule ${index + 2}`}
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={() => setSuivants((liste) => [...liste, { plaque: "", modele: "" }])}
            className="w-fit rounded-full border border-[var(--border)] px-4 py-2 text-sm text-[var(--muted)] transition-colors hover:border-[var(--accent)]/60 hover:text-[var(--accent-clair)]"
          >
            + Réserver un autre véhicule
          </button>
          {suivants.length > 0 && (
            <p className="text-xs text-[var(--muted)]">
              Chaque véhicule prend le créneau libre suivant, au même site et avec le même contact. La même prestation
              leur est appliquée.
            </p>
          )}
        </Carte>
      </Rubrique>

      <Rubrique titre="3 · La prestation" aide="Celles prévues à votre contrat">
        <div className="grid gap-3 sm:grid-cols-2">
          {[...new Set(tarifs.map((t) => t.packId))].map((id) => {
            const lignes = tarifs.filter((t) => t.packId === id);
            const ligne = lignes.find((t) => t.categorie === categorie) ?? lignes.find((t) => t.categorie === null);
            if (!ligne) return null;
            const p = ventilerHt(prixApresRemiseDuree(ligne.prixHt, remiseDureePourcent), tauxTva);
            return (
              <button
                key={id}
                type="button"
                onClick={() => setPackId(id)}
                className={`flex items-center justify-between gap-3 rounded-2xl border p-4 text-left transition-colors ${
                  packId === id ? "border-[var(--accent)] bg-[var(--surface-2)]" : "border-[var(--border)] hover:border-[var(--accent)]/50"
                }`}
              >
                <span>
                  <span className="block font-medium">{ligne.packNom}</span>
                  <span className="text-xs text-[var(--muted)]">{ligne.dureeMinutes} minutes sur place</span>
                </span>
                <Prix ventilation={p} />
              </button>
            );
          })}
        </div>
      </Rubrique>

      <Rubrique titre="4 · Infos utiles">
        <Carte className="flex flex-col gap-4">
          <label className="flex flex-col gap-1 text-sm">
            Site d&apos;intervention
            <select className="bo-champ" value={siteId} onChange={(e) => majSite(e.target.value)}>
              {sites.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.libelle ? `${s.libelle} — ` : ""}
                  {s.adresse}, {s.ville}
                </option>
              ))}
            </select>
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-sm">
              Véhicule prêt pour
              <input
                className="bo-champ"
                value={pretPour}
                onChange={(e) => setPretPour(e.target.value)}
                placeholder="Livraison client à 14 h"
              />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              Contact sur place
              <input
                className="bo-champ"
                value={contactSurPlace}
                onChange={(e) => setContactSurPlace(e.target.value)}
                placeholder="Prénom et téléphone"
              />
            </label>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-sm">
              Emplacement des clés
              <input
                className="bo-champ"
                value={emplacementCles}
                onChange={(e) => setEmplacementCles(e.target.value)}
                placeholder="Accueil, boîte à clés…"
              />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              Commentaire
              <input className="bo-champ" value={commentaire} onChange={(e) => setCommentaire(e.target.value)} />
            </label>
          </div>
        </Carte>
      </Rubrique>

      <Rubrique titre="5 · Récapitulatif">
        <Carte className="flex flex-col gap-4">
          <dl className="grid gap-2 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs uppercase tracking-wide text-[var(--muted)]">Quand</dt>
              <dd>{jour && heureChoisie ? `${jour} à ${heureChoisie}` : "À choisir"}</dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wide text-[var(--muted)]">
                {flotte.length > 1 ? `Véhicules (${flotte.length})` : "Véhicule"}
              </dt>
              <dd>
                {plaque || "À saisir"}
                {modele ? ` · ${modele}` : ""}
                {flotte.length > 1 && (
                  <span className="block text-xs text-[var(--muted)]">
                    puis {flotte.slice(1).map((v) => v.plaque).join(", ")}
                  </span>
                )}
              </dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wide text-[var(--muted)]">Prestation</dt>
              <dd>{tarif?.packNom ?? "À choisir"}</dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wide text-[var(--muted)]">Prêt pour</dt>
              <dd>{pretPour || "—"}</dd>
            </div>
          </dl>

          {prix && (
            <div className="flex items-end justify-between gap-4 border-t border-[var(--border)] pt-4">
              <div className="text-xs text-[var(--muted)]">
                TVA {Math.round(tauxTva * 100)} % — {euros(prix.tva)}
                <br />
                Réglé par virement à échéance, aucun acompte.
              </div>
              <Prix ventilation={prix} taille="grand" />
            </div>
          )}

          {erreur && (
            <p className="rounded-xl border border-[var(--danger)]/40 bg-[var(--danger)]/10 p-3 text-sm text-[var(--danger)]">
              {erreur}
            </p>
          )}

          {partiel && (
            <div className="flex flex-col gap-2 rounded-xl border border-[var(--warning)]/40 bg-[var(--warning)]/10 p-3 text-sm">
              <p className="font-medium">Une partie seulement a pu être posée.</p>
              <ul className="flex flex-col gap-1 text-xs">
                {partiel.map((ligne) => (
                  <li key={ligne}>{ligne}</li>
                ))}
              </ul>
              <Link href="/espace-pro/rendez-vous" className="w-fit text-xs underline">
                Voir les rendez-vous enregistrés
              </Link>
            </div>
          )}

          <button
            type="button"
            onClick={envoyer}
            disabled={!complet || envoi}
            className="rounded-full bg-[var(--accent-2)] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-40"
          >
            {envoi
              ? "Enregistrement…"
              : flotte.length > 1
                ? `Confirmer les ${flotte.length} rendez-vous`
                : "Confirmer le rendez-vous"}
          </button>
        </Carte>
      </Rubrique>
    </div>
  );
}
