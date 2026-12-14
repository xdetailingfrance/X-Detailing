/**
 * Recherche d'entreprise par SIRET, via l'API publique de l'État.
 *
 * recherche-entreprises.api.gouv.fr est gratuite et sans clé. Elle sert à
 * pré-remplir une fiche, jamais à la valider : si elle ne répond pas, la
 * saisie manuelle prend le relais. Un client réel ne doit pas être refusé
 * parce qu'un service tiers est en panne.
 *
 * Rien d'autre que le SIRET demandé ne sort d'ici : ni le nom de
 * l'utilisateur, ni son adresse, ni la moindre donnée de X Detailing.
 */
import { normaliserSiret, siretValide } from "@/lib/pro";

const RACINE = "https://recherche-entreprises.api.gouv.fr/search";

export type FicheSiret = {
  siret: string;
  siren: string;
  raisonSociale: string;
  formeJuridique: string | null;
  codeNaf: string | null;
  libelleNaf: string | null;
  adresse: string | null;
  codePostal: string | null;
  ville: string | null;
};

type ReponseApi = {
  results?: {
    nom_complet?: string;
    nom_raison_sociale?: string;
    siren?: string;
    nature_juridique?: string;
    activite_principale?: string;
    libelle_activite_principale?: string;
    siege?: {
      siret?: string;
      numero_voie?: string;
      type_voie?: string;
      libelle_voie?: string;
      adresse?: string;
      code_postal?: string;
      libelle_commune?: string;
    };
  }[];
};

/**
 * La fiche publique d'un SIRET, ou null.
 *
 * Null couvre les trois cas qui se traitent pareil pour l'utilisateur :
 * SIRET inconnu, service indisponible, réponse illisible. L'écran propose
 * alors la saisie manuelle.
 */
export async function chercherSiret(valeur: string): Promise<FicheSiret | null> {
  const siret = normaliserSiret(valeur);
  if (!siretValide(siret)) return null;

  try {
    const reponse = await fetch(`${RACINE}?q=${siret}&page=1&per_page=1`, {
      headers: { Accept: "application/json" },
      // Une recherche d'entreprise n'a pas à faire attendre un formulaire.
      signal: AbortSignal.timeout(5000),
      cache: "no-store",
    });
    if (!reponse.ok) return null;
    const donnees = (await reponse.json()) as ReponseApi;
    const resultat = donnees.results?.[0];
    if (!resultat) return null;

    const siege = resultat.siege ?? {};
    // L'adresse arrive tantôt assemblée, tantôt en morceaux.
    const assemblee =
      siege.adresse ??
      [siege.numero_voie, siege.type_voie, siege.libelle_voie].filter(Boolean).join(" ").trim();

    return {
      siret: siege.siret ?? siret,
      siren: resultat.siren ?? siret.slice(0, 9),
      raisonSociale: resultat.nom_complet ?? resultat.nom_raison_sociale ?? "",
      formeJuridique: resultat.nature_juridique ?? null,
      codeNaf: resultat.activite_principale ?? null,
      libelleNaf: resultat.libelle_activite_principale ?? null,
      adresse: assemblee || null,
      codePostal: siege.code_postal ?? null,
      ville: siege.libelle_commune ?? null,
    };
  } catch {
    return null;
  }
}
