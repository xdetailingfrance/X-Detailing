/**
 * Qui émet la facture d'un lavage : X Detailing, ou le licencié qui l'a fait.
 * L'identité est figée à l'émission : un déménagement ne réécrit rien.
 */
import { ENTREPRISE, adresseComplete, ventilerTva, type VentilationTva } from "@/lib/entreprise";
import type { Licencie } from "@/generated/prisma/client";

export type Emetteur = {
  raisonSociale: string;
  lignes: string[];
  ville: string;
  /** Nul : X Detailing, dont le régime vit dans entreprise.ts. */
  tva: { assujetti: boolean; numero: string | null } | null;
  /** Exigée quand un tiers établit la facture à la place du vendeur. */
  mention: string | null;
};

export const X_DETAILING: Emetteur = {
  raisonSociale: ENTREPRISE.raisonSociale,
  lignes: [
    `${ENTREPRISE.formeJuridique}${ENTREPRISE.capital ? ` au capital de ${ENTREPRISE.capital}` : ""}`,
    adresseComplete(),
    `SIRET ${ENTREPRISE.siret} · ${ENTREPRISE.rcs} ${ENTREPRISE.siren}`,
    `TVA ${ENTREPRISE.tva} · NAF ${ENTREPRISE.naf.code}`,
    [ENTREPRISE.email, ENTREPRISE.telephone].filter(Boolean).join(" · "),
  ],
  ville: ENTREPRISE.adresse.ville,
  tva: null,
  mention: null,
};

type Identite = Pick<Licencie, "prenom" | "nom" | "raisonSociale" | "statutJuridique" | "siret" | "assujettiTva" | "numeroTva" | "adresse" | "codePostal" | "ville" | "email" | "telephone">;

export function emetteurLicencie(l: Identite): Emetteur {
  const ei = l.statutJuridique === "AUTO_ENTREPRENEUR";
  // « EI » accompagne obligatoirement le nom d'un entrepreneur individuel.
  const nom = ei ? `${l.prenom} ${l.nom} EI` : l.raisonSociale;
  return {
    raisonSociale: nom,
    lignes: [
      ...(ei && l.raisonSociale.toLowerCase() !== `${l.prenom} ${l.nom}`.toLowerCase() ? [l.raisonSociale] : []),
      "Licencié X Detailing",
      `${l.adresse}, ${l.codePostal} ${l.ville}`,
      `SIRET ${l.siret}${l.assujettiTva && l.numeroTva ? ` · TVA ${l.numeroTva}` : ""}`,
      `${l.email} · ${l.telephone}`,
    ],
    ville: l.ville,
    tva: { assujetti: l.assujettiTva, numero: l.numeroTva },
    mention: `Facture établie par ${ENTREPRISE.raisonSociale} au nom et pour le compte de ${nom}.`,
  };
}

export const emetteurDe = (facture: { emetteur?: unknown }): Emetteur => (facture.emetteur as Emetteur | null | undefined) ?? X_DETAILING;

const TAUX_TVA = 0.2;
export function tvaDe(emetteur: Emetteur, montantTtc: number): VentilationTva | null {
  if (!emetteur.tva) return ventilerTva(montantTtc);
  if (!emetteur.tva.assujetti) return { assujetti: false, mention: "TVA non applicable, article 293 B du CGI" };
  const ht = Math.round((montantTtc / (1 + TAUX_TVA)) * 100) / 100;
  return { assujetti: true, taux: TAUX_TVA, ht, tva: Math.round((montantTtc - ht) * 100) / 100, ttc: montantTtc };
}
