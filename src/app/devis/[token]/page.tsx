import { notFound } from "next/navigation";
import LogoMarque from "@/components/accueil/LogoMarque";
import { devisParToken, marquerDevisConsulte } from "@/lib/devis";
import { devisAvecRelations } from "@/lib/queries";
import { verifierRetourPaiementDevis } from "@/lib/paiement";
import { formatParis } from "@/lib/heure";
import { euros } from "@/lib/pro";
import { libelleDuree, libellePassages, TAUX_TVA_DEVIS, totauxDevis } from "@/lib/devisSociete";
import DevisActions from "./DevisActions";

export const dynamic = "force-dynamic";

// Document de devis public, consultable sans authentification (jeton non
// deviné) — reproduit le générateur de devis avec logo/tarifs demandé,
// converti en vraie page plutôt qu'un PDF envoyé par e-mail.
export default async function DevisPublicPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ paiement?: string; session_id?: string }>;
}) {
  const { token } = await params;
  const retour = await searchParams;
  const devisBrut = await devisParToken(token);
  if (!devisBrut) notFound();

  // La première consultation du client fait passer le devis "envoyé" à
  // "consulté" — comme un accusé de lecture.
  await marquerDevisConsulte(devisBrut);
  // Retour de Stripe : l'acompte n'est validé qu'après vérification.
  if (retour.paiement === "reussi" && retour.session_id) await verifierRetourPaiementDevis(devisBrut.id, retour.session_id);
  const devis = (await devisAvecRelations(devisBrut.id))!;

  const societe = devis.lignes ? totauxDevis(devis.lignes, devis.dureeMois) : null;
  const options = devis.optionIds.flatMap((id) => devis.options.find((o) => o.id === id) ?? []);

   return (
     <div className="min-h-screen bg-[var(--background)] flex justify-center p-6">
       <div className="w-full max-w-lg flex flex-col gap-6">
         <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-6 flex flex-col gap-4">
           <div className="flex items-center justify-between">
             <div className="flex items-center gap-2">
                  <LogoMarque className="h-10 w-10" />
                  <span className="font-semibold tracking-wide">X Detailing</span>
                </div>
                <span className="text-xs text-[var(--muted)]">
                  Devis du {formatParis(devis.createdAt, { dateStyle: "short" })}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 text-sm border-t border-b border-[var(--border)] py-4">
                {devis.numeroDevis && <Info titre="Devis n°" valeur={devis.numeroDevis} />}
                <Info titre="Client" valeur={devis.nomClient} />
                <Info titre="Téléphone" valeur={devis.telephoneClient} />
                {devis.raisonSociale && <Info titre="Société" valeur={devis.raisonSociale} />}
                <Info titre="Adresse" valeur={`${devis.adresse}, ${devis.ville}`} />
                {societe ? (
                  <Info titre="Durée" valeur={libelleDuree(devis.dureeMois)} />
                ) : (
                  <Info titre="Véhicule" valeur={`${devis.vehiculeDescription || "—"} (${devis.categorieVehicule})`} />
                )}
                {devis.dateHeureSouhaitee && (
                  <Info
                    titre="Créneau proposé"
                    valeur={formatParis(devis.dateHeureSouhaitee, { dateStyle: "long", timeStyle: "short" })}
                  />
                )}
              </div>
              {/* Le créneau n'est pas bloqué par le devis : l'annoncer comme
                  acquis exposerait le client à le perdre en acceptant. */}
              {devis.dateHeureSouhaitee && (
                <p className="text-xs text-[var(--muted)]">
                  Le créneau proposé reste sous réserve de disponibilité au moment de votre acceptation.
                </p>
              )}

              <div className="flex flex-col gap-2 text-sm">
                {societe ? (
                  <>
                    {devis.lignes!.map((l, i) => (
                      <div key={i} className="flex items-start justify-between gap-4">
                        <span>
                          {l.libelle}
                          <span className="block text-[var(--muted)]">{libellePassages(l)}</span>
                        </span>
                        <span className="shrink-0 text-right font-medium">
                          {euros(l.prixHt)} HT
                          {l.rythme === "MOIS" && <span className="block font-normal text-[var(--muted)]">par mois</span>}
                        </span>
                      </div>
                    ))}
                    <Montant nom={`Total HT${devis.dureeMois ? ` sur ${libelleDuree(devis.dureeMois)}` : ""}`} valeur={societe.ht} />
                    <Montant nom={`TVA ${Math.round(TAUX_TVA_DEVIS * 100)} %`} valeur={societe.tva} />
                  </>
                ) : (
                  <>
                    <div className="flex items-center justify-between">
                      <span>{devis.pack?.nom}</span>
                      <span className="font-medium">
                        {euros(devis.prixTotal - devis.fraisDeplacement - options.reduce((total, o) => total + o.prix, 0))}
                      </span>
                    </div>
                    {options.map((o, i) => (
                      <Montant key={i} nom={`+ ${o.nom}`} valeur={o.prix} />
                    ))}
                    {devis.fraisDeplacement > 0 && <Montant nom="+ Déplacement" valeur={devis.fraisDeplacement} />}
                  </>
                )}
                <div className="flex items-center justify-between border-t border-[var(--border)] pt-2 font-semibold">
                  <span>Total{societe ? " TTC" : ""}</span>
                  <span>{euros(devis.prixTotal)}</span>
                </div>
                {devis.avecAcompte && <Montant nom="Acompte à régler pour confirmer (10 %)" valeur={devis.acompte} />}
              </div>
              {devis.precisions && <p className="whitespace-pre-line text-sm text-[var(--muted)]">{devis.precisions}</p>}
            </div>

          <DevisActions token={token} statut={devis.statut} avecAcompte={devis.avecAcompte} societe={!!societe} />
        </div>
      </div>
    );
}

function Montant({ nom, valeur }: { nom: string; valeur: number }) {
  return (
    <div className="flex items-center justify-between gap-4 text-[var(--muted)]">
      <span>{nom}</span>
      <span>{euros(valeur)}</span>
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

