"use client";

import { useEffect, useRef, useState } from "react";
import Studio from "./voiture/Studio";
import Voiture from "./voiture/Voiture";
import Utilitaire from "./voiture/Utilitaire";
import Agent from "./voiture/Agent";
import type { OptionPublique, PrestationPublique } from "@/lib/prestationsPubliques";
import { dateParis, decalerJour, formatParis, jourParis } from "@/lib/heure";
import ListeAttente from "@/components/vitrine/ListeAttente";
import { Bonnet, LignesFormule } from "@/components/vitrine/ui";
import { prixCourt } from "@/lib/vitrine";

// Parcours de réservation immersif de la page d'accueil.
//
// 1 Prestation (cartes de la page) → 2 Véhicule → 3 Options → 4 Créneau →
// 5 Coordonnées → 6 Confirmation. L'utilitaire de service X Detailing
// accompagne le client : il traverse l'écran au choix de la prestation,
// roule d'étape en étape sur la route de progression, arrive devant le
// domicile avant les coordonnées. La scène finale (voiture propre, agent
// qui remercie) ne s'affiche qu'après l'enregistrement RÉEL de la
// réservation par /api/reservation.
//
// Les animations ne bloquent jamais : un appui les passe, elles sont
// ignorées si l'appareil demande moins d'animations, et toutes les
// saisies sont conservées quand on revient en arrière.

type Etape = 2 | 3 | 4 | 5 | 6;
// Résultat du calcul de déplacement : un supplément, ou la raison de son
// absence. « frais: null » signifie hors barème, pas gratuit. La clé est
// l'adresse qui a servi au calcul : elle évite de relancer la requête pour
// une adresse inchangée, sans recourir à un ref lu pendant le rendu.
type Route = { cle: string } & (
  | { distanceKm: number; frais: number | null; horsBareme: boolean; distanceMaxKm?: number; depuis?: string; secteur?: string }
  | { erreur: string }
);
type Transition = "depart" | "domicile" | "final" | null;

const ETAPES = [
  { n: 1, libelle: "Prestation" },
  { n: 2, libelle: "Véhicule" },
  { n: 3, libelle: "Options" },
  { n: 4, libelle: "Créneau" },
  { n: 5, libelle: "Coordonnées" },
  { n: 6, libelle: "Confirmation" },
] as const;

const DUREE_TRANSITION: Record<Exclude<Transition, null>, number> = { depart: 1600, domicile: 1900, final: 2600};

const CATEGORIES: Record<string, { libelle: string; exemple: string }> = {
  CITADINE: { libelle: "Citadine", exemple: "Clio, 208, Polo…" },
  BERLINE: { libelle: "Berline", exemple: "308, Golf, Série 3…" },
  SUV: { libelle: "SUV", exemple: "3008, Tiguan, X1…" },
  MONOSPACE: { libelle: "Monospace", exemple: "Scénic, Touran…" },
  UTILITAIRE: { libelle: "Utilitaire", exemple: "Kangoo, Trafic…" },
};

const CHAMPS_VIDES = {
  prenom: "",
  nom: "",
  telephone: "",
  email: "",
  adresse: "",
  codePostal: "",
  ville: "",
  marque: "",
  modele: "",
  precisions: "",
};
type Coordonnees = typeof CHAMPS_VIDES;

type Confirmation = {
  reference: string;
  prestation: string;
  options: string[];
  quand: string;
  adresse: string;
  prixTotal: number;
  acompte: number;
  // Acompte réellement payé (validé par Stripe côté serveur).
  paye: boolean;
  // Bloqué sur la carte, débité quand un laveur accepte.
  bloque?: boolean;
  smsEnvoye: boolean;
};

type RetourPaiement = { confirmation: Confirmation; prenom: string };

const euros = (n: number) => n.toLocaleString("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 2 });

// Jours à venir en heure de Paris (là où X Detailing intervient), quel que
// soit le fuseau de l'appareil du client.
function prochainsJours(n: number) {
  const jours: { iso: string; jour: string; date: string }[] = [];
  const aujourdhui = jourParis(new Date());
  for (let i = 0; i < n; i++) {
    const iso = decalerJour(aujourdhui, i);
    const midi = dateParis(iso, "12:00");
    // Tous les jours sont proposés, dimanche compris : l'API des créneaux
    // dit ensuite lesquels sont réellement ouverts (un seul départ le
    // dimanche). Écarter le jour ici fermait une ouverture pourtant active
    // côté serveur.
    jours.push({
      iso,
      jour: i === 0 ? "Auj." : i === 1 ? "Demain" : formatParis(midi, { weekday: "short" }),
        date: formatParis(midi, { day: "numeric", month: "short" }),
      });
    }
    return jours;
}

function mouvementReduit() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export default function ExperiencePrestations({
  prestations,
  options,
  paiementEnLigne,
}: {
  prestations: PrestationPublique[];
  options: OptionPublique[];
  paiementEnLigne: boolean;
}) {
  const [choix, setChoix] = useState<PrestationPublique | null>(null);
  const [depart, setDepart] = useState<DOMRect | null>(null);
  const [retour, setRetour] = useState<RetourPaiement | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  // Retour de Stripe Checkout : le serveur relit la session chez Stripe ;
  // la scène finale ne s'ouvre que si le paiement est réellement validé.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const issue = params.get("paiement");
    const sessionId = params.get("session_id");
    // Arrivée depuis une autre page (« Réserver cette formule » sur les
    // tarifs ou une page ville) : le parcours s'ouvre sur la formule
    // demandée, et l'adresse est nettoyée pour qu'un rechargement ne le
    // rouvre pas.
    const demandee = params.get("formule");
    if (demandee && !sessionId) {
      const prestation = prestations.find((p) => p.packId === demandee);
      history.replaceState(null, "", `${window.location.pathname}#formules`);
      if (!prestation) return;
      // Une image plus tard : la carte est alors en place, et sa position
      // sert de point de départ à l'ouverture du parcours.
      const image = requestAnimationFrame(() => {
        setDepart(document.getElementById(`formule-${demandee}`)?.getBoundingClientRect() ?? null);
        setChoix(prestation);
      });
      return () => cancelAnimationFrame(image);
    }
    if (!issue || !sessionId) return;
    history.replaceState(null, "", window.location.pathname);
    const annuler = issue === "annule" ? "&annuler=1" : "";
    fetch(`/api/reservation/paiement?session_id=${encodeURIComponent(sessionId)}${annuler}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.paye) {
          const prestation = prestations.find((p) => p.packId === d.packId) ?? prestations[0];
          setRetour({ confirmation: d.confirmation, prenom: d.prenom });
          setChoix(prestation);
        } else if (issue === "annule") {
          setMessage("Paiement annulé : votre créneau a été libéré. Vous pouvez recommencer quand vous voulez.");
        } else {
          setMessage("Le paiement n'a pas été validé : aucune réservation n'est confirmée. Vous pouvez réessayer.");
        }
      })
      .catch(() => setMessage("Impossible de vérifier le paiement pour le moment. Contactez-nous si vous avez été débité."));
  }, [prestations]);

    return (
      <>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: "18px" }}>
          {prestations.map((p) => (
            <CartePrestation
              key={p.packId}
              prestation={p}
              onChoisir={(rect) => {
                setDepart(rect);
                setChoix(p);
              }}
            />
          ))}
        </div>
        {message && (
          <div className="pr-message" role="status">
            <p>{message}</p>
            <button type="button" onClick={() => setMessage(null)} aria-label="Fermer">
              ✕
            </button>
          </div>
        )}
        {choix && (
          <Parcours
            key={choix.packId}
            prestation={choix}
            options={options}
            depart={depart}
            paiementEnLigne={paiementEnLigne}
            retourPaiement={retour}
            onFermer={() => {
              setChoix(null);
              setRetour(null);
            }}
          />
        )}
      </>
    );
}

/*
 * Carte d'une formule, au dessin de la refonte de décembre 2026.
 *
 * La promotion, le prix barré et le prix affiché viennent du même calcul
 * que la réservation : ce que la carte annonce est ce qui sera facturé.
 * Le bouton ouvre le parcours ; la carte entière sert de point de départ
 * à l'animation d'ouverture.
 */
function CartePrestation({
  prestation,
  onChoisir,
}: {
  prestation: PrestationPublique;
  onChoisir: (rect: DOMRect) => void;
}) {
  const ref = useRef<HTMLElement>(null);
  // Le barré se calcule sur le même gabarit que le prix annoncé — le moins
  // cher — sinon on afficherait « 129 € au lieu de 189 € » en comparant
  // deux véhicules différents.
  const moinsCher = prestation.tarifs.reduce<{ prix: number; prixPlein: number } | null>(
    (bas, t) => (bas === null || t.prix < bas.prix ? t : bas),
    null
  );
  const remise = moinsCher !== null && moinsCher.prix < moinsCher.prixPlein;
  const vedette = prestation.vedette;
  return (
    <article
      ref={ref}
      id={`formule-${prestation.packId}`}
      className="card rv"
      style={{
        position: "relative",
        borderRadius: "28px",
        border: `1px solid ${vedette ? "rgba(124,58,237,.45)" : "rgba(11,9,18,.08)"}`,
        background: vedette ? "radial-gradient(ellipse at 50% 0%, #F1EBFF 0%, #FFFFFF 70%)" : "#FFFFFF",
        padding: "28px",
        display: "flex",
        flexDirection: "column",
        gap: "20px",
        minHeight: "540px",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px" }}>
        <span
          style={{
            fontFamily: "var(--font-geist-mono), ui-monospace, monospace",
            fontSize: "12px",
            letterSpacing: ".1em",
            color: "#5E5870",
            textTransform: "uppercase",
          }}
        >
          {prestation.duree}
        </span>
        {prestation.promotion && (
          <span
            style={{
              padding: "5px 10px",
              borderRadius: "999px",
              background: "#0F7B4A",
              color: "#fff",
              fontSize: "11px",
              fontWeight: 600,
              letterSpacing: ".06em",
              textTransform: "uppercase",
              display: "flex",
              alignItems: "center",
              gap: "6px",
              flexShrink: 0,
            }}
          >
            {prestation.promotion.noel && <Bonnet largeur={18} hauteur={16} />}
            {prestation.promotion.mention}
          </span>
        )}
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
        {prestation.surtitre && (
          <span
            style={{
              fontSize: "12px",
              fontWeight: 600,
              color: "#6D28D9",
              letterSpacing: ".08em",
              textTransform: "uppercase",
            }}
          >
            {prestation.surtitre}
          </span>
        )}
        <h3 style={{ margin: 0, fontWeight: 700, fontSize: "25px", lineHeight: 1.15, letterSpacing: "-.03em" }}>
          {prestation.titre}
        </h3>
        {prestation.accroche && (
          <p style={{ margin: 0, fontSize: "15px", lineHeight: 1.5, color: "#4A4458" }}>{prestation.accroche}</p>
        )}
      </div>
      <LignesFormule lignes={prestation.lignes} />
      {moinsCher && (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "4px",
            paddingTop: "18px",
            borderTop: "1px solid rgba(11,9,18,.08)",
          }}
        >
          <span style={{ fontSize: "13px", color: "#5E5870" }}>
            à partir de{remise && <> <s>{prixCourt(moinsCher.prixPlein)}</s></>}
          </span>
          <span style={{ fontWeight: 700, fontSize: "38px", letterSpacing: "-.04em" }}>{prixCourt(moinsCher.prix)}</span>
        </div>
      )}
      <button
        type="button"
        className="btn"
        onClick={() => ref.current && onChoisir(ref.current.getBoundingClientRect())}
        style={{
          height: "50px",
          borderRadius: "999px",
          background: vedette ? "#7C3AED" : "#FFFFFF",
          color: vedette ? "#FFFFFF" : "#0B0912",
          border: `1px solid ${vedette ? "#7C3AED" : "rgba(11,9,18,.14)"}`,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontWeight: 600,
          fontSize: "15px",
          cursor: "pointer",
        }}
      >
        Réserver cette formule
      </button>
    </article>
  );
}

function Parcours({
  prestation,
  options,
  depart,
  paiementEnLigne,
  retourPaiement,
  onFermer,
}: {
  prestation: PrestationPublique;
  options: OptionPublique[];
  depart: DOMRect | null;
  paiementEnLigne: boolean;
  retourPaiement: RetourPaiement | null;
  onFermer: () => void;
}) {
  const [reduit] = useState(mouvementReduit);
  const [etape, setEtape] = useState<Etape>(retourPaiement ? 6 : 2);
  const [sens, setSens] = useState<"avance" | "recule">("avance");
  const [transition, setTransition] = useState<Transition>(reduit ? null : retourPaiement ? "final" : "depart");
  const [categorie, setCategorie] = useState<string | null>(null);
  const [choixOptions, setChoixOptions] = useState<string[]>([]);
  const [jour, setJour] = useState<string | null>(null);
  const [heure, setHeure] = useState<string | null>(null);
  const [secteur, setSecteur] = useState<string | null>(null);
  const [coordonnees, setCoordonnees] = useState<Coordonnees>(
    retourPaiement ? { ...CHAMPS_VIDES, prenom: retourPaiement.prenom } : CHAMPS_VIDES
  );
  const [confirmation, setConfirmation] = useState<Confirmation | null>(retourPaiement?.confirmation ?? null);
  const racineRef = useRef<HTMLDivElement>(null);
  const contenuRef = useRef<HTMLDivElement>(null);
  const titreRef = useRef<HTMLHeadingElement>(null);

  // Ouverture : la carte choisie s'agrandit jusqu'au plein écran.
  useEffect(() => {
    const declencheur = document.activeElement as HTMLElement | null;
    document.body.style.overflow = "hidden";
    const racine = racineRef.current;
    if (racine && depart && !reduit) {
      const { innerWidth: l, innerHeight: h } = window;
      racine.animate(
        [
          { clipPath: `inset(${depart.top}px ${l - depart.right}px ${h - depart.bottom}px ${depart.left}px round24px)` },
          { clipPath: "inset(0px 0px 0px 0px round 0px)" },
        ],
        { duration: 600, easing: "cubic-bezier(0.65, 0, 0.25, 1)" }
      );
    }
    return () => {
      document.body.style.overflow = "";
      declencheur?.focus?.();
    };
  }, [depart, reduit]);

   // Fin automatique des grandes transitions.
   useEffect(() => {
     if (!transition) return;
     const minuteur = window.setTimeout(() => setTransition(null), DUREE_TRANSITION[transition]);
     return () => clearTimeout(minuteur);
   }, [transition]);

   // Chaque étape repart du haut (le formulaire précédent peut être long).
   useEffect(() => {
     contenuRef.current?.scrollTo({ top: 0 });
   }, [etape]);

   useEffect(() => {
     if (!transition) titreRef.current?.focus({ preventScroll: true });
   }, [etape, transition]);

   useEffect(() => {
     const touche = (e: KeyboardEvent) => {
       if (e.key === "Escape") onFermer();
     };
     window.addEventListener("keydown", touche);
     return () => window.removeEventListener("keydown", touche);
   }, [onFermer]);

   const tarif = prestation.tarifs.find((t) => t.categorie === categorie) ?? null;
   // Une option à l'unité (ex. par siège) figure autant de fois que la
   // quantité choisie dans choixOptions.
   const quantite = (id: string) => choixOptions.filter((x) => x === id).length;
   const optionsChoisies = options
     .filter((o) => choixOptions.includes(o.id))
     .map((o) => ({ ...o, quantite: quantite(o.id) }));
   const total = (tarif?.prix ?? 0) + optionsChoisies.reduce((s, o) => s + o.prix * o.quantite, 0);
   const groupes = [...new Set(options.map((o) => o.groupe))];
   const changerQuantite = (id: string, n: number) =>
     setChoixOptions((actuelles) => [...actuelles.filter((x) => x !== id), ...Array<string>(n).fill(id)]);

   const allerA = (suivante: Etape, grandeTransition: Transition = null) => {
     setSens(suivante > etape ? "avance" : "recule");
     setEtape(suivante);
     if (grandeTransition && !reduit) setTransition(grandeTransition);
   };
   const retour = () => allerA((etape - 1) as Etape);

  const quand =
    jour && heure
      ? formatParis(dateParis(jour, heure), { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })
      : null;

  return (
    <div
      ref={racineRef}
      className="pr"
      data-etape={etape}
      role="dialog"
      aria-modal="true"
      aria-labelledby="pr-titre"
    >
      <div className="pr-barre">
        {etape > 2 && etape < 6 ? (
          <button type="button" onClick={retour} className="pr-rond" aria-label="Étape précédente">
            ←
          </button>
        ) : (
          <span className="w-10 flex-none" />
        )}
        <p className="min-w-0 flex-1 truncate text-center text-xs font-semibold uppercase tracking-[0.25em] text-[var(--chrome)]/80">
          {prestation.titre}
        </p>
        <button type="button" onClick={onFermer} className="pr-rond" aria-label="Fermer">
          ✕
        </button>
      </div>

            <Route etape={etape} sens={sens} />

            <div className="pr-contenu" ref={contenuRef}>
              {etape === 6 && confirmation && (
                <div className="pr-scene-finale" aria-hidden="true">
                  <Studio>
                    <div className="pr-finale-voiture">
                      <Voiture id="voiture-finale" className="balaye-boucle phares-allumes brillante" />
                    </div>
                    <span className="pr-etincelle" style={{ left: "30%", top: "58%" }} />
                    <span className="pr-etincelle" style={{ left: "52%", top: "50%", animationDelay: "0.5s" }} />
                    <span className="pr-etincelle" style={{ left: "68%", top: "62%", animationDelay: "1s" }} />
                    <div className="pr-agent">
                      <Agent />
                      <p className="pr-bulle">
                        Merci{coordonnees.prenom ? `, ${coordonnees.prenom}` : ""} !
                      </p>
                    </div>
                  </Studio>
                </div>
              )}

             <section className="pr-panneau" key={etape} data-sens={sens}>
               <p className="pr-sur-titre">
                 Étape {etape}/6 · {ETAPES[etape - 1].libelle}
               </p>

               {etape === 2 && (
                 <>
                   <h2 id="pr-titre" ref={titreRef} tabIndex={-1} className="pr-titre">
                     Quel est votre véhicule ?
                   </h2>
                   <div className="mt-5 grid gap-3">
                     {prestation.tarifs.map((t) => (
                       <button
                         key={t.categorie}
                         type="button"
                         aria-pressed={categorie === t.categorie}
                         className={`pr-choix ${categorie === t.categorie ? "choisi" : ""}`}
                         onClick={() => {
                           setCategorie(t.categorie);
                           window.setTimeout(() => allerA(3), reduit ? 0 : 280);
                     }}
                 >
                    <span>
                      <span className="block font-semibold text-[var(--encre)]">{CATEGORIES[t.categorie]?.libelle?? t.categorie}</span>
                      <span className="block text-xs text-[var(--chrome)]/60">{CATEGORIES[t.categorie]?.exemple}</span>
                    </span>
                    <span className="flex flex-col items-end leading-tight">
                      <span className="text-lg font-semibold text-[var(--encre)]">{euros(t.prix)}</span>
                      {t.prix < t.prixPlein && (
                        <span className="text-xs text-[var(--chrome)]/55 line-through">{euros(t.prixPlein)}</span>
                      )}
                    </span>
                  </button>
                ))}
              </div>
            </>
          )}

          {etape === 3 && tarif && (
            <>
              <h2 id="pr-titre" ref={titreRef} tabIndex={-1} className="pr-titre">
                Des options ?
              </h2>
              <div className="mt-5 grid gap-3">
                {options.length === 0 && <p className="text-sm text-[var(--chrome)]/60">Aucune option disponible pour le moment.</p>}
                {groupes.map((groupe) => (
                  <div key={groupe ?? "autres"} className="grid gap-3">
                    {groupe && <p className="pr-groupe">{groupe}</p>}
                    {options
                      .filter((o) => o.groupe === groupe)
                      .map((o) => {
                        const n = quantite(o.id);
                        const coche = n > 0;
                        return (
                          <div key={o.id} className={`pr-choix pr-option ${coche ? "choisi" : ""}`}>
                            <button
                              type="button"
                              role="checkbox"
                              aria-checked={coche}
                              className="pr-option-bascule"
                              onClick={() => changerQuantite(o.id, coche ? 0 : 1)}
                            >
                              <span className="flex items-center gap-3 text-left">
                                <span className={`pr-case ${coche ? "cochee" : ""}`} aria-hidden="true" />
                                <span className="font-semibold text-[var(--encre)]">
                                  {o.nom}
                                  {o.unite && <span className="font-normal text-[var(--chrome)]/60"> · par {o.unite}</span>}
                                </span>
                              </span>
                              <span className="shrink-0 font-semibold text-[var(--encre)]">+ {euros(o.prix)}</span>
                            </button>
                            {coche && o.quantiteMax > 1 && (
                              <div className="pr-quantite">
                                <button
                                  type="button"
                                  aria-label={`Un ${o.unite ?? "élément"} de moins`}
                                  onClick={() => changerQuantite(o.id, n - 1)}
                                >
                                  −
                                </button>
                                <span aria-live="polite">
                                  {n} {o.unite}
                                  {n > 1 ? "s" : ""}
                                </span>
                                <button
                                  type="button"
                                  aria-label={`Un ${o.unite ?? "élément"} de plus`}
                                  disabled={n >= o.quantiteMax}
                                  onClick={() => changerQuantite(o.id, n + 1)}
                                >
                                  +
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                  </div>
                ))}
                </div>
                <Recapitulatif prestation={prestation} tarif={tarif} options={optionsChoisies} total={total} />
                <button type="button" className="pr-principal mt-5" onClick={() => allerA(4)}>
                  {optionsChoisies.length ? "Continuer" : "Continuer sans option"}
                </button>
              </>
            )}

            {etape === 4 && (
              <EtapeCreneau
                titreRef={titreRef}
                packId={prestation.packId}
                secteur={secteur}
                jour={jour}
                heure={heure}
                onJour={(j) => {
                  setJour(j);
                  setHeure(null);
                }}
                onHeure={(h, j) => {
                  // Le jour affiché par défaut n'a pas forcément été cliqué.
                  setJour(j);
                  setHeure(h);
                  allerA(5, "domicile");
                }}
              />
            )}

          {etape === 5 && tarif && jour && heure && (
            <EtapeCoordonnees
              titreRef={titreRef}
              valeurs={coordonnees}
              onChange={setCoordonnees}
              onSecteur={setSecteur}
              recap={(deplacement, totalAvecRoute) => (
                <Recapitulatif
                  prestation={prestation}
                  tarif={tarif}
                  options={optionsChoisies}
                  total={totalAvecRoute}
                  deplacement={deplacement}
                  quand={quand}
                  compact
                />
              )}
              envoi={{ packId: prestation.packId, categorie: tarif.categorie, optionIds: choixOptions, jour, heure }}
              paiementEnLigne={paiementEnLigne}
              totalPrestations={total}
              onCreneauPris={() => {
                setHeure(null);
                allerA(4);
              }}
              onConfirme={(c) => {
                setConfirmation(c);
                allerA(6, "final");
              }}
            />
          )}

          {etape === 6 && confirmation && (
            <div className="pr-confirmation">
              <h2 id="pr-titre" ref={titreRef} tabIndex={-1} className="pr-titre">
                {confirmation.bloque ? "Demande envoyée" : confirmation.paye ? "Réservation confirmée" : "Réservation enregistrée"}
              </h2>
              <p className="mt-2 text-sm text-[var(--chrome)]/75">
                Référence <span className="font-semibold tracking-[0.15em] text-[var(--encre)]">{confirmation.reference}</span>
              </p>
              <dl className="mt-5 grid gap-2 text-sm">
                <Info terme="Prestation" valeur={[confirmation.prestation, ...confirmation.options].join(" + ")}/>
                <Info terme="Rendez-vous" valeur={confirmation.quand} majuscule />
                <Info terme="Adresse" valeur={confirmation.adresse} />
                <Info terme="Prix" valeur={`${euros(confirmation.prixTotal)} · acompte 10 % : ${euros(confirmation.acompte)}`} />
              </dl>
              <p className="mt-4 text-xs leading-relaxed text-[var(--chrome)]/60">
                {confirmation.bloque ? (
                  <>
                    L&apos;acompte de {euros(confirmation.acompte)} est bloqué sur votre carte, pas débité. Il le sera
                    seulement si un laveur accepte. Sinon, le blocage est levé et vous ne payez rien. Vous recevez la
                    réponse par SMS.
                  </>
                  ) : confirmation.paye ? (
                  <>
                    Acompte de {euros(confirmation.acompte)} payé par carte (Stripe). Le solde de{" "}
                    {euros(Math.round((confirmation.prixTotal - confirmation.acompte) * 100) / 100)} se règle à la fin de
                    la prestation. Vous recevez la confirmation par SMS.
                  </>
                ) : (
                  <>
                    {confirmation.smsEnvoye ? "Un SMS de confirmation vient de vous être envoyé. " : ""}
                         Aucun paiement n&apos;a été effectué en ligne : X Detailing vous recontacte pour confirmer votre
                          opérateur et le règlement de l&apos;acompte.
                        </>
                      )}
                    </p>
                    <button type="button" className="pr-principal mt-6" onClick={onFermer}>
                      Terminer
                    </button>
                  </div>
                )}
              </section>
            </div>

            {(etape === 3 || etape === 4) && tarif && (
              <div className="pr-total" aria-live="polite">
                <span className="text-xs uppercase tracking-[0.2em] text-[var(--chrome)]/60">Total</span>
                <span key={total} className="pr-total-montant">
                  {euros(total)}
                </span>
              </div>
            )}

        {transition && (
          <button
            type="button"
            className={`pr-transition pr-transition--${transition}`}
            onClick={() => setTransition(null)}
            aria-label="Passer l'animation"
          >
            {transition === "domicile" ? (
              <Studio className="avec-domicile">
                <div className="pr-van-domicile">
                  <Utilitaire className="roule" />
                </div>
              </Studio>
            ) : transition === "final" ? (
              <Studio>
                <div className="pr-final-logo">
                  {/* eslint-disable-next-line @next/next/no-img-element -- logo officiel */}
                  <img src="/marque/logo-transparent-640.webp" alt="" />
                </div>
              </Studio>
            ) : (
              <>
                <span className="pr-vitesse" />
                <div className="pr-van-traverse">
                  <Utilitaire className="roule" />
                </div>
              </>
            )}
          </button>
        )}
      </div>
    );
}

// Route de progression : l'utilitaire roule jusqu'à l'étape en cours.
function Route({ etape, sens }: { etape: number; sens: "avance" | "recule" }) {
  const [roule, setRoule] = useState(false);
  const precedente = useRef(etape);
  useEffect(() => {
    if (precedente.current === etape) return;
    precedente.current = etape;
    const debut = window.setTimeout(() => setRoule(true), 0);
    const fin = window.setTimeout(() => setRoule(false), 900);
    return () => {
      clearTimeout(debut);
      clearTimeout(fin);
    };
  }, [etape]);
  const progression = (etape - 1) / (ETAPES.length - 1);
  return (
    <div className="pr-route" aria-label={`Étape ${etape} sur 6`}>
      <div className="pr-route-piste">
        <span className="pr-route-faite" style={{ width: `${progression * 100}%` }} />
        {ETAPES.map((e) => (
          <span
            key={e.n}
                className={`pr-route-borne ${e.n < etape ? "faite" : e.n === etape ? "en-cours" : ""}`}
                style={{ left: `${((e.n - 1) / (ETAPES.length - 1)) * 100}%` }}
            >
              <span className="pr-route-libelle">{e.libelle}</span>
            </span>
          ))}
          <span className="pr-route-van" style={{ left: `${progression * 100}%` }} data-sens={sens}>
            <Utilitaire className={roule ? "roule" : ""} />
          </span>
        </div>
      </div>
    );
}

function Recapitulatif({
  prestation,
  tarif,
  options,
  total,
  deplacement,
  quand,
  compact,
}: {
  prestation: PrestationPublique;
  tarif: { categorie: string; prix: number; prixPlein: number };
  options: (OptionPublique & { quantite: number })[];
  total: number;
  /**
   * Supplément de route, une fois l'adresse connue. Il est déjà compris dans
   * `total` : le récapitulatif ne fait que le montrer, pour que le client
   * retrouve le montant qu'on lui a annoncé au lieu de chercher d'où vient
   * la différence. Avant l'étape des coordonnées, il n'existe pas encore.
   */
  deplacement?: { frais: number; distanceKm: number } | null;
  quand?: string | null;
  compact?: boolean;
}) {
  return (
    <div className={`pr-recap ${compact ? "compact" : ""}`}>
      <p className="text-[11px] font-semibold uppercase tracking-[0.25em] text-[var(--chrome)]/55">Votre commande</p>
      <ul className="mt-3 grid gap-1.5 text-sm">
        <li className="flex justify-between gap-4">
          <span>
            {prestation.titre} · {CATEGORIES[tarif.categorie]?.libelle ?? tarif.categorie}
          </span>
          <span className="text-[var(--encre)]">{euros(tarif.prixPlein)}</span>
        </li>
        {/* La remise apparaît en ligne, exactement comme sur la facture : un
            total déjà net ne montre pas au client ce qu'il a économisé. */}
        {tarif.prix < tarif.prixPlein && (
          <li className="pr-recap-option flex justify-between gap-4">
            <span>Promotion{prestation.promotion ? ` ${prestation.promotion.nom}` : ""}</span>
            <span className="text-[var(--violet-vif)]">− {euros(tarif.prixPlein - tarif.prix)}</span>
          </li>
        )}
        {options.map((o) => (
          <li key={o.id} className="pr-recap-option flex justify-between gap-4">
            <span>
              {o.nom}
              {o.quantite > 1 ? ` × ${o.quantite}` : ""}
            </span>
            <span className="text-[var(--encre)]">+ {euros(o.prix * o.quantite)}</span>
          </li>
        ))}
        {deplacement && (
          <li className="pr-recap-option flex justify-between gap-4">
            <span>Déplacement · {Math.round(deplacement.distanceKm)} km</span>
            <span className="text-[var(--encre)]">
              {deplacement.frais === 0 ? "offert" : `+ ${euros(deplacement.frais)}`}
            </span>
          </li>
        )}
        {quand && (
          <li className="text-[var(--chrome)]/70 first-letter:uppercase">{quand}</li>
        )}
      </ul>
      <div className="mt-3 flex items-baseline justify-between border-t border-[var(--encre)]/10 pt-3">
        <span className="text-sm text-[var(--chrome)]/70">Total · acompte 10 % : {euros(Math.round(total * 10) /100)}</span>
        <span key={total} className="pr-total-montant text-xl">
          {euros(total)}
        </span>
      </div>
    </div>
  );
}

function Info({ terme, valeur, majuscule }: { terme: string; valeur: string; majuscule?: boolean }) {
  return (
    <div className="pr-info">
      <dt>{terme}</dt>
      <dd className={majuscule ? "first-letter:uppercase" : ""}>{valeur}</dd>
    </div>
  );
}

function EtapeCreneau({
  titreRef,
  packId,
  secteur,
  jour,
  heure,
  onJour,
  onHeure,
}: {
  titreRef: React.RefObject<HTMLHeadingElement | null>;
  packId: string;
  /** Connu après une première saisie d'adresse : les créneaux sont ceux de son laveur. */
  secteur: string | null;
  jour: string | null;
  heure: string | null;
  onJour: (j: string) => void;
  onHeure: (h: string, jour: string) => void;
}) {
  const [jours] = useState(() => prochainsJours(14));
  const jourChoisi = jour ?? jours[0].iso;
  const [resultat, setResultat] = useState<{ jour: string; creneaux: string[] } | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

   useEffect(() => {
     let annule = false;
     fetch(`/api/reservation/creneaux?packId=${encodeURIComponent(packId)}&jour=${jourChoisi}${secteur ? `&secteur=${secteur}` : ""}`)
       .then((r) => r.json())
       .then((d) => {
         if (annule) return;
         setErreur(null);
         setResultat({ jour: jourChoisi, creneaux: d.creneaux ?? [] });
       })
       .catch(() => !annule && setErreur("Impossible de charger les créneaux. Réessayez."));
     return () => {
       annule = true;
     };
   }, [packId, jourChoisi, secteur]);

   const creneaux = resultat?.jour === jourChoisi ? resultat.creneaux : null;

  return (
    <>
      <h2 id="pr-titre" ref={titreRef} tabIndex={-1} className="pr-titre">
        Quand venons-nous ?
      </h2>
      <div className="pr-jours mt-5" role="listbox" aria-label="Jour">
        {jours.map((j) => (
          <button
            key={j.iso}
            type="button"
            role="option"
            aria-selected={j.iso === jourChoisi}
            className={`pr-jour ${j.iso === jourChoisi ? "choisi" : ""}`}
            onClick={() => onJour(j.iso)}
          >
            <span className="text-[11px] uppercase tracking-[0.15em] text-[var(--chrome)]/60">{j.jour}</span>
            <span className="text-sm font-semibold text-[var(--encre)]">{j.date}</span>
          </button>
        ))}
      </div>
      <div className="mt-5 min-h-[120px]">
        {erreur && <p className="text-sm text-[var(--danger)]">{erreur}</p>}
        {!erreur && creneaux === null && <p className="text-sm text-[var(--chrome)]/60">Recherche des créneaux libres…</p>}
        {creneaux?.length === 0 && (
          <p className="text-sm text-[var(--chrome)]/60">Plus de créneau libre ce jour-là : essayez un autre jour.</p>
        )}
        {creneaux && creneaux.length > 0 && (
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {creneaux.map((h) => (
              <button key={h} type="button" className={`pr-creneau ${heure === h ? "choisi" : ""}`} onClick={() => onHeure(h, jourChoisi)}>
                {`${Number(h.slice(0, 2))}h${h.endsWith(":00") ? "" : h.slice(3)}`}
              </button>
            ))}
          </div>
        )}
      </div>
      <p className="mt-3 text-[11px] text-[var(--chrome)]/45">
        Créneaux calculés selon les horaires et le planning réels de nos opérateurs.
      </p>
    </>
  );
}

function EtapeCoordonnees({
  titreRef,
  valeurs,
  onChange,
  onSecteur,
  recap,
  envoi,
  paiementEnLigne,
  totalPrestations,
  onCreneauPris,
  onConfirme,
}: {
  titreRef: React.RefObject<HTMLHeadingElement | null>;
  valeurs: Coordonnees;
  onChange: (v: Coordonnees) => void;
  onSecteur: (id: string | null) => void;
  /**
   * Rendu à la demande plutôt que reçu tout fait : le supplément de route
   * n'est connu qu'ici, après la saisie de l'adresse, et un récapitulatif
   * figé par le parent afficherait un total que le client ne paiera pas.
   */
  recap: (deplacement: { frais: number; distanceKm: number } | null, total: number) => React.ReactNode;
  envoi: { packId: string; categorie: string; optionIds: string[]; jour: string; heure: string };
  paiementEnLigne: boolean;
  totalPrestations: number;
  onCreneauPris: () => void;
  onConfirme: (c: Confirmation) => void;
}) {
  const [redirection, setRedirection] = useState(false);
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  // Supplément de route, calculé dès que l'adresse est renseignée : le client
  // voit le montant complet avant de payer, jamais après.
  const [route, setRoute] = useState<Route | null>(null);
  const [routeEnCours, setRouteEnCours] = useState(false);

  const horsBareme = route !== null && "horsBareme" in route && route.horsBareme;
  const frais = route !== null && "frais" in route ? (route.frais ?? 0) : 0;
  // Rien à montrer tant que la route n'est pas calculée, ou si elle est hors
  // barème : dans ce cas la réservation est refusée, pas facturée à zéro.
  const deplacementAffiche =
    route !== null && "distanceKm" in route && !horsBareme
      ? { frais, distanceKm: route.distanceKm }
      : null;
  const total = Math.round((totalPrestations + frais) * 100) / 100;
  const acompte = Math.round(total * 10) / 100;

  const cle = `${valeurs.adresse.trim()}|${valeurs.codePostal.trim()}|${valeurs.ville.trim()}`;
  async function calculerRoute() {
    if (!valeurs.adresse.trim() || !valeurs.ville.trim() || routeEnCours || route?.cle === cle) return;
    setRouteEnCours(true);
    try {
      const res = await fetch("/api/reservation/deplacement", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ adresse: valeurs.adresse, ville: valeurs.ville, codePostal: valeurs.codePostal }),
      });
      const data = await res.json();
      if (res.ok) onSecteur(data.secteur ?? null);
      setRoute(res.ok ? { cle, ...data } : { cle, erreur: data.error ?? "Calcul indisponible." });
    } catch {
      setRoute({ cle, erreur: "Calcul indisponible." });
    } finally {
      setRouteEnCours(false);
    }
  }
  const champ = (nom: keyof Coordonnees) => ({
    name: nom,
    value: valeurs[nom],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => onChange({ ...valeurs, [nom]: e.target.value }),
    // Calcul à la sortie du champ, pas à chaque frappe : une requête par
    // lettre tapée ferait bannir le géocodeur public.
    ...(nom === "adresse" || nom === "ville" || nom === "codePostal" ? { onBlur: calculerRoute } : {}),
  });

   async function envoyer(e: React.FormEvent<HTMLFormElement>) {
     e.preventDefault();
     setErreur(null);
     setEnCours(true);
     const piege = new FormData(e.currentTarget).get("site");
     try {
       const res = await fetch("/api/reservation", {
         method: "POST",
         headers: { "Content-Type": "application/json" },
         body: JSON.stringify({ ...valeurs, ...envoi, site: piege }),
       });
       const data = await res.json();
       if (res.status === 409) {
         onCreneauPris();
         return;
       }
       if (!res.ok) throw new Error(data.error ?? "La réservation n'a pas pu être enregistrée.");
       if (data.paiement?.url) {
         // Paiement de l'acompte sur la page sécurisée de Stripe.
         setRedirection(true);
         window.location.assign(data.paiement.url);
         return;
       }
       onConfirme(data);
     } catch (err) {
       setErreur(err instanceof Error ? err.message : "La réservation n'a pas pu être enregistrée.");
     } finally {
       setEnCours(false);
     }
   }

   return (
     <>
       <h2 id="pr-titre" ref={titreRef} tabIndex={-1} className="pr-titre">
         Où intervenons-nous ?
       </h2>
       <div className="mt-4">{recap(deplacementAffiche, total)}</div>
       <form onSubmit={envoyer} className="mt-5 grid grid-cols-2 gap-3">
         <Champ libelle="Prénom" requis auto="given-name" {...champ("prenom")} />
         <Champ libelle="Nom" requis auto="family-name" {...champ("nom")} />
         <Champ libelle="Téléphone" requis type="tel" auto="tel" large {...champ("telephone")} />
         <Champ libelle="E-mail (facultatif)" type="email" auto="email" large {...champ("email")} />
         <Champ libelle="Adresse d'intervention" requis auto="street-address" large {...champ("adresse")} />
         <Champ libelle="Code postal" auto="postal-code" {...champ("codePostal")} />
         <Champ libelle="Ville" requis auto="address-level2" {...champ("ville")} />
         <div className="col-span-2" aria-live="polite">
           {routeEnCours && <p className="text-xs text-[var(--chrome)]/60">Calcul du trajet…</p>}
           {!routeEnCours && route && "erreur" in route && (
             <p className="text-xs text-[var(--chrome)]/60">
               {route.erreur} Les frais de déplacement seront confirmés avec vous.
             </p>
           )}
           {!routeEnCours && route && "distanceKm" in route && (
             horsBareme ? (
               <ListeAttente ville={valeurs.ville.trim()} codePostal={valeurs.codePostal.trim()} />
             ) : (
               <div className="rounded-md border border-[var(--encre)]/10 bg-black/[0.03] px-3 py-2 text-xs">
                 <p className="text-[var(--chrome)]/70">
                   {Math.round(route.distanceKm)} km de trajet ·{" "}
                   <strong className="text-[var(--encre)]">
                     {frais === 0 ? "déplacement offert" : `frais de déplacement ${euros(frais)}`}
                   </strong>
                 </p>
                 <p className="mt-0.5 text-[var(--chrome)]/55">
                   Prestations {euros(totalPrestations)} + déplacement {euros(frais)} ={" "}
                   <strong className="text-[var(--encre)]">{euros(total)}</strong>
                 </p>
               </div>
             )
           )}
         </div>
         <Champ libelle="Marque (facultatif)" {...champ("marque")} />
         <Champ libelle="Modèle (facultatif)" {...champ("modele")} />
         <label className="col-span-2 flex flex-col gap-1 text-xs text-[var(--chrome)]/70">
           Précisions (accès, parking…)
           <textarea rows={2} maxLength={500} className="pr-champ" {...champ("precisions")} />
          </label>
          {/* Champ piège anti-robots, invisible */}
          <input type="text" name="site" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" />
          {erreur && <p className="col-span-2 text-sm text-[var(--danger)]">{erreur}</p>}
          <button
            type="submit"
            disabled={enCours || redirection || routeEnCours || horsBareme}
            className="pr-principal col-span-2"
          >
            {redirection
              ? "Redirection vers le paiement…"
              : enCours
                ? "Enregistrement…"
                : paiementEnLigne
                  ? `Bloquer l'acompte · ${euros(acompte)}`
                  : "Confirmer la réservation"}
          </button>
          {paiementEnLigne && (
            <p className="col-span-2 text-center text-[11px] leading-relaxed text-[var(--chrome)]/55">
              Paiement sécurisé par Stripe. L&apos;acompte est bloqué sur votre carte, et débité seulement quand un
              laveur accepte. Le solde se règle à la fin de la prestation.
            </p>
          )}
        </form>
      </>
    );
}

function Champ({
  libelle,
  requis,
  type = "text",
  auto,
  large,
  name,
  value,
  onChange,
  onBlur,
}: {
  libelle: string;
  requis?: boolean;
  type?: string;
  auto?: string;
  large?: boolean;
  name: string;
  value: string;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  /** Sortie du champ : c'est ce qui déclenche le calcul du déplacement. */
  onBlur?: (e: React.FocusEvent<HTMLInputElement>) => void;
}) {
  return (
    <label className={`flex flex-col gap-1 text-xs text-[var(--chrome)]/70 ${large ? "col-span-2" : ""}`}>
      {libelle}
      <input
        name={name}
        type={type}
        required={requis}
        autoComplete={auto}
        value={value}
        onChange={onChange}
        onBlur={onBlur}
        className="pr-champ"
      />
    </label>
  );
}

