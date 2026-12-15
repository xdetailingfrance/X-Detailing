/*
 * Mise en forme de la description d'une formule.
 *
 * La description se saisit au back-office, en texte libre : une phrase
 * d'introduction, parfois des puces, parfois des rubriques (« INTÉRIEUR : »),
 * parfois une seule longue phrase. Affichée telle quelle dans une carte,
 * elle fait un pavé. Ce module la découpe en lignes — rien n'est réécrit
 * ni ajouté, le texte est seulement réparti.
 */

export type IconePoint =
  | "coche"
  | "sans"
  | "aspiration"
  | "ouvrant"
  | "shampoing"
  | "siege"
  | "vitre"
  | "eclat"
  | "plus"
  | "mousse"
  | "eponge"
  | "roue"
  | "sechage"
  | "etoile"
  | "controle";

export type LigneFormule =
  /** Phrase d'introduction. */
  | { type: "texte"; texte: string }
  /** Rubrique : « Intérieur », « À l'extérieur ». */
  | { type: "titre"; texte: string }
  /** Un geste compris dans la formule. */
  | { type: "point"; texte: string; icone: IconePoint }
  /** Ce que la formule ne comprend pas (« Sans shampouinage… »). */
  | { type: "sans"; texte: string };

// Le pictogramme se choisit au mot : celui qui apparaît le plus tôt dans la
// ligne l'emporte (« seuils de portes et vitres » parle d'abord des portes).
const ICONES: [RegExp, IconePoint][] = [
  [/aspir/i, "aspiration"],
  [/shamp/i, "shampoing"],
  [/pr[ée]-?lavage|mousse/i, "mousse"],
  [/s[ée]chage|rin[çc]age/i, "sechage"],
  [/vitr/i, "vitre"],
  [/jante|roue|pneu/i, "roue"],
  [/ouvrant|porte|seuil/i, "ouvrant"],
  [/cuir|alcantara|si[èe]ge/i, "siege"],
  [/contr[ôo]le/i, "controle"],
  [/finition|parfum/i, "eclat"],
  [/inclus|tout le/i, "plus"],
  [/lavage|carrosserie/i, "eponge"],
  [/plastique|tableau de bord|d[ée]poussi/i, "eclat"],
];

export function iconePour(texte: string): IconePoint {
  let choix: IconePoint = "coche";
  let position = Infinity;
  for (const [motif, icone] of ICONES) {
    const trouve = texte.search(motif);
    if (trouve !== -1 && trouve < position) {
      position = trouve;
      choix = icone;
    }
  }
  return choix;
}

// Un geste commence par l'un de ces mots : c'est ce qui permet de couper
// « aspiration des sièges, moquettes et tapis, dépoussiérage des plastiques »
// en deux gestes et non en trois morceaux.
const DEBUT_DE_GESTE =
  /^(aspiration|d[ée]poussi[ée]rage|nettoyage|lavage|pr[ée]-?lavage|shamp\w+|s[ée]chage|rin[çc]age|finitions?|traitement|protection|lustrage|polissage|d[ée]graissage|d[ée]contamination|application|d[ée]sinfection|contr[ôo]le)\b/i;

const majuscule = (texte: string) => texte.charAt(0).toUpperCase() + texte.slice(1);
const net = (texte: string) => majuscule(texte.trim().replace(/[.;,]+$/, "").trim());

/** « INTÉRIEUR » → « Intérieur » ; un titre déjà en minuscules est laissé tel quel. */
function titre(texte: string) {
  const propre = texte.trim().replace(/\s*:$/, "");
  return propre === propre.toUpperCase() ? majuscule(propre.toLowerCase()) : majuscule(propre);
}

/** Les gestes d'une énumération, ou null si elle ne se laisse pas couper proprement. */
function gestes(enumeration: string): string[] | null {
  const morceaux = enumeration.split(/,\s+/);
  const groupes: string[] = [];
  for (const morceau of morceaux) {
    if (groupes.length === 0 || DEBUT_DE_GESTE.test(morceau)) groupes.push(morceau);
    else groupes[groupes.length - 1] += `, ${morceau}`;
  }
  return groupes.length > 1 && groupes.every((g) => DEBUT_DE_GESTE.test(g)) ? groupes : null;
}

function point(texte: string): LigneFormule {
  const propre = net(texte);
  return /^sans\b/i.test(propre) ? { type: "sans", texte: propre } : { type: "point", texte: propre, icone: iconePour(propre) };
}

export function lignesDescription(description: string | null | undefined): LigneFormule[] {
  if (!description) return [];
  const lignes: LigneFormule[] = [];
  const bruts = description
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const aDesPuces = bruts.some((l) => /^[•\-–*·]\s*/.test(l));

  for (const brut of bruts) {
    if (/^[•\-–*·]\s*/.test(brut)) {
      lignes.push(point(brut.replace(/^[•\-–*·]\s*/, "")));
      continue;
    }
    // Rubrique seule sur sa ligne : « INTÉRIEUR : ».
    if (/:$/.test(brut) && brut.length <= 40) {
      lignes.push({ type: "titre", texte: titre(brut) });
      continue;
    }
    // Texte libre : une phrase à la fois.
    for (const phrase of brut.split(/(?<=[.!?])\s+/).filter(Boolean)) {
      if (/^sans\b/i.test(phrase)) {
        lignes.push(point(phrase));
        continue;
      }
      // « Rubrique : geste, geste, geste. »
      const coupe = phrase.match(/^([^:]{3,60}?)\s*:\s+(.+)$/);
      const liste = coupe ? gestes(coupe[2].replace(/\.$/, "")) : null;
      if (coupe && liste) {
        lignes.push({ type: "titre", texte: titre(coupe[1]) });
        lignes.push(...liste.map(point));
        continue;
      }
      // Dans une description à puces, la phrase est l'introduction. Sans
      // puces, chaque phrase est une ligne de la liste.
      lignes.push(aDesPuces ? { type: "texte", texte: phrase.trim() } : point(phrase));
    }
  }
  return lignes;
}
