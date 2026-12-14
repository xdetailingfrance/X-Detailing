"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { ModePaiement, PhotoPrestation, StatutRendezVous } from "@/lib/types";
import PartagePosition from "@/components/PartagePosition";
import PhotoTiles from "@/components/PhotoTiles";
import SignaturePad from "@/components/SignaturePad";
import { dureeLisible, formatParis } from "@/lib/heure";

type Historique = { horodatage: string; libelle: string };

type EtatWorkflow = {
  statut: StatutRendezVous;
  routeDemarreeAt: string | null;
  signatureControleDataUrl: string | null;
  photosAvant: PhotoPrestation[];
  photosApres: PhotoPrestation[];
  signatureFinDataUrl: string | null;
  modePaiement: ModePaiement | null;
  lienPaiementEnvoyeAt: string | null;
  numeroFacture: string | null;
  historique: Historique[];
};

const LIBELLE_STATUT: Record<StatutRendezVous, string> = {
  EN_ATTENTE: "En attente de confirmation",
  CONFIRME: "Confirmé — prêt à démarrer",
  EN_ROUTE: "En route",
  ARRIVE: "Arrivé",
  CONTROLE: "Contrôle & signature de début",
  PHOTOS_AVANT: "Photos avant",
  LAVAGE: "Prestation en cours",
  PHOTOS_APRES: "Photos après",
  PAIEMENT: "Paiement",
  EN_COURS: "En cours",
  TERMINE: "Clôturé",
  ANNULE: "Annulé",
};

export default function WorkflowPanel({
  rendezVousId,
  statut,
  client,
  adresse,
  vehicule,
  pack,
  options,
  dureeMinutes,
  resteAPayer,
  dateHeure,
  routeDemarreeAt,
  signatureControleDataUrl,
  photosAvant,
  photosApres,
  signatureFinDataUrl,
  modePaiement,
  lienPaiementEnvoyeAt,
  numeroFacture,
  historique,
  suiviToken,
  societe,
  pretPour,
  contactSurPlace,
  emplacementCles,
  commentairePro,
}: {
  rendezVousId: string;
  statut: StatutRendezVous;
  client: string;
  adresse: string;
  vehicule: string;
  pack: string;
  options: string[];
  dureeMinutes: number;
  resteAPayer: number;
  dateHeure: string;
  routeDemarreeAt: string | null;
  signatureControleDataUrl: string | null;
  photosAvant: PhotoPrestation[];
  photosApres: PhotoPrestation[];
  signatureFinDataUrl: string | null;
  modePaiement: ModePaiement | null;
  lienPaiementEnvoyeAt: string | null;
  numeroFacture: string | null;
  historique: Historique[];
  suiviToken: string;
  /** Raison sociale, quand la prestation est faite pour une société. */
  societe: string | null;
  pretPour: string | null;
  contactSurPlace: string | null;
  emplacementCles: string | null;
  commentairePro: string | null;
}) {
  const router = useRouter();
  const [etat, setEtat] = useState<EtatWorkflow>({
    statut,
    routeDemarreeAt,
    signatureControleDataUrl,
    photosAvant,
    photosApres,
    signatureFinDataUrl,
    modePaiement,
    lienPaiementEnvoyeAt,
    numeroFacture,
    historique,
  });
  const [especesVerifiees, setEspecesVerifiees] = useState(false);
  // Le reste à payer vient du serveur. Après un supplément, la valeur
  // renvoyée par l'API s'affiche tout de suite, sans attendre que
  // router.refresh() ait reconstruit la page — devant le client, un montant
  // qui met deux secondes à bouger fait douter.
  const [resteLocal, setResteLocal] = useState<number | null>(null);
  // Deux boutons plutôt qu'un signe moins à saisir : sur le pavé numérique
  // d'un téléphone, devant un client, taper « -25 » est une source d'erreur.
  const [sens, setSens] = useState<"plus" | "moins" | null>(null);
  const [supplementMontant, setSupplementMontant] = useState("");
  const [supplementMotif, setSupplementMotif] = useState("");
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

   const reste = resteLocal ?? resteAPayer;

  async function envoyer(action: Record<string, unknown>) {
     setEnCours(true);
     setErreur(null);
     const res = await fetch(`/api/operateur/rendez-vous/${rendezVousId}/workflow`, {
       method: "POST",
       headers: { "Content-Type": "application/json" },
       body: JSON.stringify(action),
     });
     const data = await res.json().catch(() => ({}));
     setEnCours(false);
     if (!res.ok) {
       setErreur(data.error ?? "Action impossible.");
       return;
     }
     setEtat({
       statut: data.statut,
       routeDemarreeAt: data.routeDemarreeAt,
       signatureControleDataUrl: data.signatureControleDataUrl,
       photosAvant: data.photosAvant,
       photosApres: data.photosApres,
       signatureFinDataUrl: data.signatureFinDataUrl,
       modePaiement: data.modePaiement,
       lienPaiementEnvoyeAt: data.lienPaiementEnvoyeAt,
       numeroFacture: data.numeroFacture,
       historique: data.historique,
     });
     router.refresh();
   }

  /**
   * Supplément accepté par le client en fin de prestation. Il part avant
   * l'encaissement : c'est ce qui manquait, le montant encaissé au terminal
   * ne correspondait pas à la facture émise.
   */
  /**
   * Correction de montant posée devant le client, avant d'encaisser.
   *
   * Positive quand la prestation a débordé, négative quand une partie n'a
   * pas été faite. Chaque correction est une ligne de facture à part : les
   * fondre ferait disparaître la raison.
   */
  async function poserCorrection() {
    const valeur = Number(supplementMontant.replace(",", ".")) || 0;
    if (valeur <= 0) return;
    const signe = sens === "moins" ? -valeur : valeur;
    setEnCours(true);
    setErreur(null);
    const res = await fetch(`/api/operateur/rendez-vous/${rendezVousId}/supplement`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ montant: signe, motif: supplementMotif }),
    });
    const data = await res.json().catch(() => ({}));
    setEnCours(false);
    if (!res.ok) {
      setErreur(data.error ?? "Correction impossible.");
      return;
    }
    setResteLocal(reste + signe);
    setSens(null);
    setSupplementMontant("");
    setSupplementMotif("");
    router.refresh();
  }

  /**
   * Envoi d'une photo réelle. L'image part en multipart vers une route dédiée
   * qui la dépose d'abord dans le stockage privé, puis seulement ensuite coche
   * l'angle : dans l'autre ordre, une coupure réseau validerait une étape sans
   * photo, et le workflow autoriserait la suite sur une preuve absente.
   *
   * Rend le message d'erreur plutôt que de le poser dans l'état global : il
   * s'affiche sous la tuile concernée, là où l'opérateur regarde.
   */
  async function envoyerPhoto(etape: "avant" | "apres", fichier: File, libelle: string) {
    const formulaire = new FormData();
    formulaire.append("etape", etape);
    formulaire.append("fichier", fichier);
    // L'étiquette part avec la photo : une photo arrivée sans elle oblige à
    // un second aller-retour, sur un réseau de chantier souvent mauvais.
    formulaire.append("libelle", libelle);

    const res = await fetch(`/api/operateur/rendez-vous/${rendezVousId}/photo`, {
      method: "POST",
      body: formulaire,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return data.error ?? "Envoi impossible.";

    setEtat((precedent) => ({
      ...precedent,
      statut: data.statut,
      photosAvant: data.photosAvant,
      photosApres: data.photosApres,
      historique: data.historique,
    }));
    router.refresh();
    return null;
  }

  /** Renomme ou retire une photo déjà envoyée. */
  async function actionPhoto(corps: Record<string, unknown>) {
    const res = await fetch(`/api/operateur/rendez-vous/${rendezVousId}/workflow`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(corps),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return data.error ?? "Action impossible.";
    setEtat((precedent) => ({
      ...precedent,
      photosAvant: data.photosAvant,
      photosApres: data.photosApres,
      historique: data.historique,
    }));
    router.refresh();
    return null;
  }

   
   

   return (
     <div className="flex flex-col gap-6">
       <div>
         <h1 className="text-2xl font-semibold">
           {societe ?? client}
           {societe && (
             <span className="ml-2 align-middle rounded-full border border-[var(--accent)]/50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--accent-clair)]">
               Pro
             </span>
           )}
         </h1>
         <p className="text-[var(--muted)] text-sm mt-1">
           {formatParis(new Date(dateHeure), { dateStyle: "long", timeStyle: "short" })} ·{" "}
           {LIBELLE_STATUT[etat.statut]}
         </p>
       </div>

      <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4 grid grid-cols-2 gap-4 text-sm">
        <Info titre="Adresse" valeur={adresse} />
        <Info titre="Véhicule" valeur={vehicule} />
        <Info titre="Pack" valeur={`${pack} (${dureeLisible(dureeMinutes)})`} />
        <Info titre="Options" valeur={options.length > 0 ? options.join(", ") : "Aucune"} />
        {/* Un professionnel règle par virement à échéance : il n'y a rien à
            encaisser sur place, et afficher un montant ferait réclamer de
            l'argent à un accueil qui n'a pas à en donner. */}
        {societe ? (
          <Info titre="Facturation" valeur="Société — virement à échéance" />
        ) : (
          <Info titre="Reste à payer" valeur={`${reste.toFixed(2)} €`} />
        )}
        {pretPour && <Info titre="Véhicule attendu pour" valeur={pretPour} />}
        {contactSurPlace && <Info titre="Contact sur place" valeur={contactSurPlace} />}
        {emplacementCles && <Info titre="Clés" valeur={emplacementCles} />}
        {commentairePro && <Info titre="Consigne" valeur={commentairePro} />}
        <Info
          titre="Lien de suivi client"
          valeur={`/suivi/${suiviToken}`}
        />
      </div>

      {erreur && (
        <p className="text-sm text-[var(--warning)] rounded-md border border-[var(--warning)] bg-[var(--surface)]px-3 py-2">
          {erreur}
        </p>
      )}

        {etat.statut === "ANNULE" && (
          <p className="text-sm text-[var(--muted)]">Ce rendez-vous a été annulé.</p>
        )}

        {etat.statut === "EN_ATTENTE" && (
          <p className="text-sm text-[var(--muted)]">En attente de confirmation par la direction.</p>
        )}

      {etat.statut === "CONFIRME" && (
        <Etape titre="Démarrer la route">
          <button
            onClick={() => envoyer({ type: "DEMARRER_ROUTE" })}
            disabled={enCours}
            className="rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-medium hover:bg-[var(--accent-2)] transition disabled:opacity-50 self-start"
          >
            Démarrer la route
          </button>
        </Etape>
      )}

      {etat.statut === "EN_ROUTE" && etat.routeDemarreeAt && (
        <Etape titre="En route vers le client">
          <PartagePosition rendezVousId={rendezVousId} />
          <button
            onClick={() => envoyer({ type: "CONFIRMER_ARRIVEE" })}
            disabled={enCours}
            className="rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-medium hover:bg-[var(--accent-2)] transition disabled:opacity-50 self-start"
          >
            Je suis arrivé sur place
          </button>
        </Etape>
      )}

        {etat.statut === "CONTROLE" && (
          <Etape titre="Contrôle véhicule & signature client">
            <p className="text-sm text-[var(--muted)]">
              Vérifiez le véhicule, la catégorie et le prix avec le client avant de commencer.
            </p>
            {!etat.signatureControleDataUrl ? (
              <SignaturePad
              label="Signature du client (accord contrôle)"
              onValider={(dataUrl) => envoyer({ type: "SIGNATURE_CONTROLE", dataUrl })}
              disabled={enCours}
            />
          ) : (
            <>
              <p className="text-sm text-[var(--success)]">Signature enregistrée ✅ </p>
              <button
                onClick={() => envoyer({ type: "PASSER_PHOTOS_AVANT" })}
                disabled={enCours}
                className="rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-medium hover:bg-[var(--accent-2)]transition disabled:opacity-50 self-start"
              >
                Continuer vers les photos avant
              </button>
            </>
          )}
        </Etape>
      )}

      {etat.statut === "PHOTOS_AVANT" && (
        <Etape titre="Photos avant prestation (4 angles obligatoires)">
          <PhotoTiles
            photos={etat.photosAvant}
            rdvId={rendezVousId}
            etape="avant"
            onPhoto={(fichier, libelle) => envoyerPhoto("avant", fichier, libelle)}
              onEtiquette={(cle, libelle) => actionPhoto({ type: "ETIQUETER_PHOTO", etape: "avant", cle, libelle })}
              onSupprimer={(cle) => actionPhoto({ type: "SUPPRIMER_PHOTO", etape: "avant", cle })}
            disabled={enCours}
          />
          {(
            <button
              onClick={() => envoyer({ type: "PASSER_LAVAGE" })}
              disabled={enCours}
              className="rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-medium hover:bg-[var(--accent-2)] transition disabled:opacity-50 self-start"
            >
              Démarrer la prestation
            </button>
          )}
        </Etape>
      )}

      {etat.statut === "LAVAGE" && (
        <Etape titre="Prestation en cours">
          <p className="text-sm text-[var(--muted)]">Le véhicule est en cours de traitement.</p>
          <button
            onClick={() => envoyer({ type: "TERMINER_LAVAGE" })}
            disabled={enCours}
            className="rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-medium hover:bg-[var(--accent-2)] transition disabled:opacity-50 self-start"
          >
            Terminer la prestation
          </button>
        </Etape>
      )}

      {etat.statut === "PHOTOS_APRES" && (
        <Etape titre="Photos après prestation (4 angles obligatoires)">
          <PhotoTiles
            photos={etat.photosApres}
            rdvId={rendezVousId}
            etape="apres"
            onPhoto={(fichier, libelle) => envoyerPhoto("apres", fichier, libelle)}
              onEtiquette={(cle, libelle) => actionPhoto({ type: "ETIQUETER_PHOTO", etape: "apres", cle, libelle })}
              onSupprimer={(cle) => actionPhoto({ type: "SUPPRIMER_PHOTO", etape: "apres", cle })}
            disabled={enCours}
          />
          {!etat.signatureFinDataUrl && (
            <SignaturePad
              label="Signature du client (fin de prestation)"
              onValider={(dataUrl) => envoyer({ type: "SIGNATURE_FIN", dataUrl })}
              disabled={enCours}
            />
          )}
          {etat.signatureFinDataUrl && !societe && (
            <>
              <p className="text-sm text-[var(--success)]">Signature enregistrée ✅</p>
              <button
                onClick={() => envoyer({ type: "PASSER_PAIEMENT" })}
                disabled={enCours}
                className="rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-medium hover:bg-[var(--accent-2)]transition disabled:opacity-50 self-start"
              >
                Continuer vers le paiement
              </button>
            </>
          )}
          {/*
            Chez un professionnel, terminer suffit : la facture part toute
            seule à l'adresse de facturation, et la signature du responsable
            n'est demandée que si son contrat la prévoit — à un accueil de
            concession, personne n'est forcément là pour signer.
          */}
          {societe && etat.photosApres.length > 0 && (
            <>
              {!etat.signatureFinDataUrl && (
                <p className="text-sm text-[var(--muted)]">
                  Signature facultative pour {societe}. Vous pouvez terminer sans.
                </p>
              )}
              <button
                onClick={() => envoyer({ type: "TERMINER_PRESTATION" })}
                disabled={enCours}
                className="rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-medium transition hover:bg-[var(--accent-2)] disabled:opacity-50 self-start"
              >
                {enCours ? "…" : "Terminer — la facture part à la société"}
              </button>
            </>
          )}
        </Etape>
      )}

        {etat.statut === "PAIEMENT" && (
          <Etape titre={`Paiement — ${reste.toFixed(2)} € à encaisser`}>
            {/* Posé AVANT l'encaissement : c'est le moment où le client
                annonce qu'il ajoute quelque chose. Après, le montant au
                terminal et la facture ne concordent plus. */}
            {sens ? (
              <div className="flex flex-col gap-2 rounded-md border border-[var(--border)] bg-[var(--surface-2)] p-3">
                <label className="flex flex-col gap-1 text-sm">
                  {sens === "plus" ? "Montant à ajouter (€)" : "Montant à retirer (€)"}
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="0"
                    value={supplementMontant}
                    onChange={(e) => setSupplementMontant(e.target.value)}
                    placeholder={sens === "plus" ? "20" : "25"}
                    className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-base"
                  />
                </label>
                <label className="flex flex-col gap-1 text-sm">
                  Raison (elle apparaît sur la facture)
                  <input
                    value={supplementMotif}
                    onChange={(e) => setSupplementMotif(e.target.value)}
                    placeholder={sens === "plus" ? "Temps supplémentaire" : "Cuirs non traités"}
                    className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-base"
                  />
                </label>
                <div className="flex gap-2">
                  <button
                    onClick={poserCorrection}
                    disabled={
                      enCours ||
                      !(Number(supplementMontant.replace(",", ".")) > 0) ||
                      supplementMotif.trim().length < 3
                    }
                    className="rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-medium transition hover:bg-[var(--accent-2)] disabled:opacity-50"
                  >
                    {enCours ? "…" : "Appliquer"}
                  </button>
                  <button
                    onClick={() => setSens(null)}
                    disabled={enCours}
                    className="rounded-md border border-[var(--border)] px-4 py-2 text-sm disabled:opacity-50"
                  >
                    Annuler
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex gap-2">
                <button
                  onClick={() => setSens("plus")}
                  disabled={enCours}
                  className="rounded-md border border-[var(--border)] px-4 py-2 text-sm transition hover:bg-[var(--surface-2)] disabled:opacity-50"
                >
                  + Ajouter
                </button>
                <button
                  onClick={() => setSens("moins")}
                  disabled={enCours}
                  className="rounded-md border border-[var(--border)] px-4 py-2 text-sm transition hover:bg-[var(--surface-2)] disabled:opacity-50"
                >
                  − Retirer
                </button>
              </div>
            )}

            {!etat.modePaiement && (
            <div className="flex gap-2">
              <button
                onClick={() => envoyer({ type: "CHOISIR_MODE_PAIEMENT", mode: "CARTE" })}
                disabled={enCours}
                className="rounded-md border border-[var(--border)] px-4 py-2 text-sm hover:bg-[var(--surface-2)]disabled:opacity-50"
              >
                Carte
              </button>
              <button
                onClick={() => envoyer({ type: "CHOISIR_MODE_PAIEMENT", mode: "ESPECES" })}
                disabled={enCours}
                className="rounded-md border border-[var(--border)] px-4 py-2 text-sm hover:bg-[var(--surface-2)]disabled:opacity-50"
              >
                Espèces
              </button>
            </div>
          )}

          {etat.modePaiement === "CARTE" && (
            <>
              {/* Deux façons d'encaisser une carte, offertes ensemble : sur
                  place avec le téléphone ou un terminal, ou à distance par un
                  lien. Exiger l'envoi du lien avant de pouvoir confirmer
                  obligeait à en expédier un dont personne n'avait besoin. */}
              <button
                onClick={() => envoyer({ type: "CONFIRMER_PAIEMENT" })}
                disabled={enCours}
                className="self-start rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-medium transition hover:bg-[var(--accent-2)] disabled:opacity-50"
              >
                {enCours ? "…" : `Encaissé sur place — ${reste.toFixed(2)} €`}
              </button>
              <p className="text-xs text-[var(--muted)]">
                Tap to Pay, terminal bancaire : encaissez les {reste.toFixed(2)} € puis validez ici. Le
                dossier se clôture et la facture part au client.
              </p>

              {etat.lienPaiementEnvoyeAt ? (
                <p className="text-sm text-[var(--success)]">
                  Lien de paiement envoyé par SMS et e-mail. Le dossier se clôture aussi tout seul dès que le
                  client a payé.
                </p>
              ) : (
                <button
                  onClick={() => envoyer({ type: "ENVOYER_LIEN_PAIEMENT" })}
                  disabled={enCours}
                  className="self-start rounded-md border border-[var(--border)] px-4 py-2 text-sm transition hover:bg-[var(--surface-2)] disabled:opacity-50"
                >
                  Ou envoyer un lien de paiement au client
                </button>
              )}
            </>
          )}

          {etat.modePaiement === "ESPECES" && (
            <>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={especesVerifiees}
                  onChange={(e) => setEspecesVerifiees(e.target.checked)}
                />
                Espèces comptées et vérifiées ({reste.toFixed(2)} €)
              </label>
              <button
                onClick={() => envoyer({ type: "CONFIRMER_PAIEMENT" })}
                disabled={enCours || !especesVerifiees}
                className="rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-medium hover:bg-[var(--accent-2)]transition disabled:opacity-50 self-start"
              >
                Confirmer le paiement
              </button>
            </>
          )}
        </Etape>
      )}

        {etat.statut === "TERMINE" && (
          <Etape titre="Dossier clôturé">
            <p className="text-sm text-[var(--success)]">
              Paiement confirmé — facture {etat.numeroFacture}.
            </p>
            {/* Le client reçoit sa facture par e-mail, mais il arrive qu'on
                doive la lui montrer sur place : le lien est ici. */}
            <div className="flex flex-wrap gap-2">
              <a
                href={`/suivi/${suiviToken}/facture`}
                target="_blank"
                rel="noreferrer"
                className="rounded-md border border-[var(--border)] px-3 py-1.5 text-sm transition hover:bg-[var(--surface-2)]"
              >
                Ouvrir la facture
              </a>
              <a
                href={`/suivi/${suiviToken}#avis`}
                target="_blank"
                rel="noreferrer"
                className="rounded-md border border-[var(--border)] px-3 py-1.5 text-sm transition hover:bg-[var(--surface-2)]"
              >
                Page d&apos;avis du client
              </a>
            </div>
          </Etape>
        )}

        <div>
          <h2 className="text-sm font-medium mb-2">Historique</h2>
          <div className="flex flex-col gap-1 text-xs text-[var(--muted)]">
            {etat.historique
              .slice()
              .reverse()
              .map((h, index) => (
                <p key={index}>
                  {formatParis(new Date(h.horodatage), { hour: "2-digit", minute: "2-digit" })} — {h.libelle}
                </p>
              ))}
          </div>
        </div>
      </div>
    );
}

function Info({ titre, valeur }: { titre: string; valeur: string }) {
  return (
    <div>
      <p className="text-xs text-[var(--muted)] uppercase tracking-wide">{titre}</p>
      <p>{valeur}</p>
    </div>
  );
}

function Etape({ titre, children }: { titre: string; children: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4 flex flex-col gap-3">
      <h2 className="font-medium">{titre}</h2>
      {children}
    </div>
  );
}

