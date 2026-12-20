// Dates et montants, toujours à l'heure de Paris : un téléphone réglé sur un
// autre fuseau ne doit pas décaler une tournée.
const FUSEAU = "Europe/Paris";

export const euros = (n: number, decimales = 2) =>
  n.toLocaleString("fr-FR", { style: "currency", currency: "EUR", minimumFractionDigits: decimales, maximumFractionDigits: decimales });

const date = (iso: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("fr-FR", { timeZone: FUSEAU, ...options }).format(new Date(iso));

export const heure = (iso: string) => date(iso, { hour: "2-digit", minute: "2-digit" });
export const jourLong = (iso: string) => majuscule(date(iso, { weekday: "long", day: "numeric", month: "long" }));
export const jourCourt = (iso: string) => date(iso, { weekday: "short", day: "numeric", month: "short" });
export const jourMois = (iso: string) => date(iso, { day: "numeric", month: "long" });
export const jourCourtMois = (iso: string) => date(iso, { day: "numeric", month: "short" });
export const dateCourte = (iso: string) => date(iso, { day: "2-digit", month: "2-digit", year: "numeric" });

/** AAAA-MM-JJ, à Paris. */
export function cleJour(valeur: string | Date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: FUSEAU, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(valeur));
}
export function decalerJour(jour: string, n: number) {
  const d = new Date(`${jour}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
/** Lundi de la semaine, 1er du mois, 1er d'un autre mois : des clés de jour. */
export const lundiDe = (jour: string) => decalerJour(jour, -((new Date(`${jour}T12:00:00Z`).getUTCDay() + 6) % 7));
export const premierDuMois = (jour: string) => `${jour.slice(0, 7)}-01`;
export function decalerMois(jour: string, n: number) {
  const [a, m] = jour.split("-").map(Number);
  return new Date(Date.UTC(a!, m! - 1 + n, 1, 12)).toISOString().slice(0, 10);
}
/** Midi : une clé de jour affichée ne bascule jamais sur la veille. */
export const midi = (jour: string) => `${jour}T12:00:00Z`;
export const morceauxJour = (jour: string) => ({
  nom: date(midi(jour), { weekday: "short" }).replace(".", ""),
  numero: date(midi(jour), { day: "numeric" }),
});
export const moisAnnee = (jour: string) => majuscule(date(midi(jour), { month: "long", year: "numeric" }));

/** Minutes écoulées depuis minuit, à Paris : place un bloc dans l'agenda. */
export function minutesDuJour(iso: string) {
  const [h, m] = heure(iso).split(":").map(Number);
  return h * 60 + m;
}
export function finDe(iso: string, minutes: number) {
  return heure(new Date(new Date(iso).getTime() + minutes * 60000).toISOString());
}
export function duree(minutes: number) {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${String(m).padStart(2, "0")}`;
}
export const majuscule = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
export const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? "s" : ""}`;
export const initiales = (nom: string) =>
  nom.split(/\s+/).filter(Boolean).slice(0, 2).map((m) => m[0]!.toUpperCase()).join("");

/** « il y a 6 semaines » : assez précis pour se décider, pas plus. */
export function ilYa(date: string) {
  const jours = Math.max(0, Math.round((Date.now() - new Date(date).getTime()) / 86400000));
  if (jours === 0) return "aujourd'hui";
  if (jours < 14) return jours === 1 ? "hier" : `il y a ${jours} jours`;
  return jours < 60 ? `il y a ${Math.round(jours / 7)} semaines` : `il y a ${Math.round(jours / 30)} mois`;
}
