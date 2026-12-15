/**
 * Les clauses de protection du contrat professionnel.
 *
 * Ce fichier contient du texte juridique. Il a été rédigé à partir des
 * règles que la jurisprudence française applique à chacune de ces clauses,
 * et AUCUN avocat ne l'a relu. C'est un projet sérieux, pas un avis
 * juridique : avant la première signature, il se fait relire.
 *
 * Trois exigences ont guidé la rédaction, parce qu'elles sont les trois
 * motifs d'annulation les plus fréquents :
 *
 * — la clause pénale se qualifie explicitement et se précède d'une mise en
 *   demeure, faute de quoi elle ne se déclenche pas ; son montant reste
 *   révisable par le juge s'il est manifestement excessif (art. 1231-5 du
 *   code civil), donc il doit rester proportionné au préjudice prévisible ;
 * — la non-sollicitation n'est licite que proportionnée à l'intérêt
 *   qu'elle protège : elle vise des personnes déterminées, pendant une
 *   durée bornée. « Tous les clients actuels et futurs » la ferait
 *   requalifier en non-concurrence déguisée, soumise à des conditions bien
 *   plus strictes ;
 * — l'exclusivité ne survit pas au contrat. Le plafond de dix ans de
 *   l'article L330-1 du code de commerce vise la vente de biens meubles et
 *   non la prestation de services ; c'est donc le droit de la concurrence
 *   qui s'applique, et une exclusivité de service au-delà de cinq ans sort
 *   du règlement d'exemption européen 2022/720.
 *
 * Le texte produit est FIGÉ sur le contrat au moment où il est établi
 * (`Contrat.clausesJuridiques`). Retoucher ce fichier ne réécrit donc
 * jamais un contrat déjà signé — ce que le PDF remis au client
 * contredirait.
 */

export type Clause = {
  titre: string;
  /** Un alinéa par entrée. Le PDF les coupe à la largeur utile. */
  alineas: string[];
};

export type ParametresClauses = {
  prestataire: string;
  client: string;
  exclusivite: boolean;
  perimetreExclusivite?: string | null;
  /** Texte libre : s'il existe, il remplace la clause type d'exclusivité. */
  clauseExclusivite?: string | null;
  dureeMois?: number | null;
  preavisJours: number;
  confidentialiteMois: number;
  nonSollicitationMois: number;
  /** Montant de la clause pénale, en euros. Absent = pas de clause pénale. */
  penaliteForfaitaire?: number | null;
  echeanceJours: number;
};

const euros = (montant: number) => `${montant.toFixed(2).replace(".", ",")} €`;

/** « 12 mois », « 1 an », « 2 ans » — la forme la plus lisible. */
function duree(mois: number): string {
  if (mois % 12 === 0 && mois >= 12) {
    const annees = mois / 12;
    return annees === 1 ? "un (1) an" : `${annees} (${annees}) ans`;
  }
  return `${mois} (${mois}) mois`;
}

/**
 * L'exclusivité commerciale.
 *
 * Bornée au terme du contrat et à un périmètre nommé. Sans périmètre
 * explicite, elle porte sur la prestation objet du contrat et rien
 * d'autre : une exclusivité qui ne dit pas sur quoi elle porte est une
 * exclusivité qu'un juge taille lui-même.
 */
function exclusivite(p: ParametresClauses): Clause | null {
  if (!p.exclusivite) return null;
  if (p.clauseExclusivite?.trim()) {
    return { titre: "Exclusivité commerciale", alineas: [p.clauseExclusivite.trim()] };
  }
  const perimetre =
    p.perimetreExclusivite?.trim() ||
    "les prestations de nettoyage et de préparation de véhicules objet du présent contrat";
  const terme = p.dureeMois
    ? `pendant toute la durée du présent contrat, soit ${duree(p.dureeMois)}`
    : "pendant toute la durée du présent contrat";
  return {
    titre: "Exclusivité commerciale",
    alineas: [
      `Le Client confie au Prestataire, à titre exclusif, ${perimetre}, ${terme}. Il s'interdit, sur ce périmètre et pendant cette durée, de confier les mêmes prestations à un tiers ou de les réaliser lui-même.`,
      "L'exclusivité ne porte que sur le périmètre défini ci-dessus. Toute prestation qui n'y figure pas demeure libre.",
      "L'exclusivité prend fin de plein droit au terme du contrat, sans pouvoir être prolongée par tacite reconduction au-delà de cinq (5) ans.",
      "Le Prestataire s'engage en contrepartie à assurer la disponibilité convenue et à appliquer la grille tarifaire annexée pendant toute la durée de l'exclusivité.",
    ],
  };
}

/**
 * Le non-contournement.
 *
 * Elle protège ce que le Prestataire apporte : ses opérateurs, ses
 * sous-traitants, les clients qu'il présente. Elle ne protège pas ce que
 * le Client avait déjà — c'est ce qui la distingue d'une interdiction
 * générale de commercer, qui serait nulle.
 */
function nonContournement(p: ParametresClauses): Clause {
  return {
    titre: "Non-contournement",
    alineas: [
      `Le Client s'interdit, pendant la durée du contrat et pendant ${duree(p.nonSollicitationMois)} suivant son terme, de traiter directement ou par personne interposée avec les opérateurs, sous-traitants ou partenaires que le Prestataire lui a présentés dans le cadre de l'exécution du contrat, pour des prestations de même nature.`,
      "Cette interdiction ne vise que les personnes effectivement présentées par le Prestataire au cours de l'exécution du contrat, à l'exclusion de toute relation d'affaires que le Client entretenait antérieurement et dont il peut justifier.",
      "Le Prestataire souscrit le même engagement à l'égard des partenaires et fournisseurs que le Client lui aurait présentés.",
    ],
  };
}

/**
 * La non-sollicitation.
 *
 * Deux objets distincts : le personnel, et la clientèle. Chacun borné
 * dans le temps et limité aux personnes réellement en contact — une
 * clause qui viserait « tous les clients actuels et futurs » serait
 * requalifiée.
 */
function nonSollicitation(p: ParametresClauses): Clause {
  return {
    titre: "Non-sollicitation de personnel et de clientèle",
    alineas: [
      `Chaque partie s'interdit, pendant la durée du contrat et pendant ${duree(p.nonSollicitationMois)} suivant son terme, de solliciter, d'embaucher ou de faire travailler, directement ou par personne interposée, tout collaborateur de l'autre partie ayant participé à l'exécution du contrat.`,
      `Chaque partie s'interdit, pendant les mêmes durées, de démarcher les clients de l'autre partie dont elle a eu connaissance à l'occasion de l'exécution du contrat, pour des prestations de même nature.`,
      "Ces engagements ne font pas obstacle au recrutement résultant d'une candidature spontanée non provoquée, ni à la poursuite de relations d'affaires antérieures au contrat dont la partie concernée peut justifier.",
      "Les présents engagements sont limités au territoire sur lequel les prestations sont exécutées.",
    ],
  };
}

/** La confidentialité, réciproque, avec ses exceptions d'usage. */
function confidentialite(p: ParametresClauses): Clause {
  return {
    titre: "Confidentialité",
    alineas: [
      `Chaque partie s'engage à tenir confidentielles les informations de toute nature dont elle a connaissance à l'occasion du contrat — conditions tarifaires, volumes, données relatives aux véhicules et aux clients, savoir-faire, méthodes d'organisation — pendant la durée du contrat et pendant ${duree(p.confidentialiteMois)} suivant son terme.`,
      "Ne sont pas couvertes les informations déjà publiques, celles dont la partie disposait avant leur communication, et celles dont la divulgation est imposée par une disposition légale, réglementaire ou par une décision de justice. Dans ce dernier cas, la partie tenue de divulguer en informe l'autre sans délai.",
      "Chaque partie se porte fort du respect de cet engagement par ses collaborateurs et sous-traitants.",
      "Les données à caractère personnel échangées sont traitées conformément au règlement (UE) 2016/679. Chaque partie demeure responsable des traitements qu'elle met en œuvre pour son propre compte.",
    ],
  };
}

/** La résiliation : terme, préavis, manquement, effets. */
function resiliation(p: ParametresClauses): Clause {
  return {
    titre: "Résiliation",
    alineas: [
      `Chaque partie peut mettre fin au contrat à son terme en informant l'autre par lettre recommandée avec accusé de réception ou par courrier électronique avec accusé de réception, au plus tard ${p.preavisJours} jours avant l'échéance.`,
      "En cas de manquement grave de l'une des parties à ses obligations, l'autre peut résilier le contrat de plein droit trente (30) jours après une mise en demeure restée sans effet, adressée par lettre recommandée avec accusé de réception et précisant le manquement reproché.",
      "Constituent notamment un manquement grave : le défaut de paiement de deux factures successives arrivées à échéance, la méconnaissance de l'exclusivité lorsqu'elle est convenue, et la méconnaissance des engagements de confidentialité ou de non-sollicitation.",
      "La résiliation ne dispense pas le Client du règlement des prestations exécutées ni de celles déjà réservées et non annulées dans les délais prévus au contrat. Les obligations de confidentialité, de non-sollicitation et de non-contournement survivent au contrat pour la durée qui leur est propre.",
    ],
  };
}

/**
 * La clause pénale.
 *
 * Qualifiée explicitement, précédée d'une mise en demeure, et assortie du
 * rappel que le juge peut la réviser : les trois points qui font qu'elle
 * s'applique au lieu d'être écartée.
 */
function penalites(p: ParametresClauses): Clause | null {
  if (!p.penaliteForfaitaire || p.penaliteForfaitaire <= 0) return null;
  return {
    titre: "Pénalités en cas de manquement",
    alineas: [
      `En cas de méconnaissance des engagements d'exclusivité, de non-contournement, de non-sollicitation ou de confidentialité, la partie défaillante devra à l'autre une indemnité forfaitaire de ${euros(p.penaliteForfaitaire)} par manquement constaté.`,
      "Cette indemnité constitue une clause pénale au sens de l'article 1231-5 du code civil. Elle n'est due qu'après mise en demeure restée sans effet pendant quinze (15) jours, adressée par lettre recommandée avec accusé de réception et précisant le manquement reproché.",
      "Elle ne fait pas obstacle à la réparation du préjudice qui excéderait son montant, ni à la résiliation du contrat dans les conditions prévues à l'article précédent.",
      `Le retard de paiement d'une facture donne lieu, de plein droit et sans mise en demeure, aux pénalités de retard au taux de trois fois le taux d'intérêt légal ainsi qu'à l'indemnité forfaitaire de 40 € pour frais de recouvrement, conformément aux articles L441-10 et D441-5 du code de commerce. Les factures sont payables à ${p.echeanceJours} jours.`,
    ],
  };
}

/** Le droit applicable et le tribunal compétent. */
function droitApplicable(): Clause {
  return {
    titre: "Droit applicable et différends",
    alineas: [
      "Le présent contrat est soumis au droit français.",
      "Les parties s'efforceront de régler à l'amiable tout différend relatif à sa formation, son exécution ou son interprétation. À défaut d'accord dans un délai de trente (30) jours, le différend sera porté devant le tribunal de commerce compétent.",
      "La nullité éventuelle de l'une des stipulations du contrat n'emporte pas celle des autres, qui demeurent applicables.",
    ],
  };
}

/**
 * Le jeu complet, dans l'ordre où il s'imprime.
 *
 * L'exclusivité et les pénalités n'apparaissent que si elles ont été
 * convenues : un contrat ne porte pas une clause vide.
 */
export function redigerClauses(p: ParametresClauses): Clause[] {
  return [
    exclusivite(p),
    nonContournement(p),
    nonSollicitation(p),
    confidentialite(p),
    resiliation(p),
    penalites(p),
    droitApplicable(),
  ].filter((c): c is Clause => c !== null);
}

/**
 * Le texte figé, tel qu'il est rangé sur le contrat.
 *
 * Un format volontairement simple — un titre par ligne précédé de « ## »,
 * les alinéas ensuite — pour qu'il se relise sans outil et que le PDF le
 * reconstitue sans ambiguïté.
 */
export function clausesEnTexte(clauses: Clause[]): string {
  return clauses.map((c) => [`## ${c.titre}`, ...c.alineas].join("\n")).join("\n\n");
}

/** L'opération inverse, pour imprimer un contrat dont le texte est figé. */
export function clausesDepuisTexte(texte: string): Clause[] {
  const clauses: Clause[] = [];
  for (const ligne of texte.split("\n")) {
    const t = ligne.trim();
    if (!t) continue;
    if (t.startsWith("## ")) clauses.push({ titre: t.slice(3).trim(), alineas: [] });
    else if (clauses.length > 0) clauses[clauses.length - 1].alineas.push(t);
  }
  return clauses;
}
