/**
 * Une adresse e-mail saisie à la main, vérifiée avant d'être enregistrée.
 *
 * Une lettre oubliée (« gmail.om ») ne fait échouer aucun envoi visible : le
 * message part dans le vide, et le compte client portant la bonne adresse ne
 * retrouve jamais son rendez-vous. On refuse donc les fautes de frappe sur
 * les messageries courantes, en proposant la bonne adresse.
 */
const COURANTS = [
  "gmail.com", "googlemail.com", "hotmail.com", "hotmail.fr", "outlook.com", "outlook.fr", "live.com", "live.fr",
  "msn.com", "yahoo.com", "yahoo.fr", "icloud.com", "me.com", "orange.fr", "wanadoo.fr", "free.fr", "sfr.fr",
  "neuf.fr", "laposte.net", "bbox.fr", "aol.com", "protonmail.com", "proton.me",
];

function distance(a: string, b: string) {
  const ligne = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let diagonale = ligne[0];
    ligne[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const garde = ligne[j];
      ligne[j] = Math.min(ligne[j] + 1, ligne[j - 1] + 1, diagonale + (a[i - 1] === b[j - 1] ? 0 : 1));
      diagonale = garde;
    }
  }
  return ligne[b.length];
}

export type EmailLu = { ok: true; email: string | null } | { ok: false; erreur: string };

/** Vide : pas d'adresse, ce qui est permis. Sinon une adresse propre, ou la raison du refus. */
export function lireEmailSaisi(brut: unknown): EmailLu {
  const email = typeof brut === "string" ? brut.trim().toLowerCase() : "";
  if (!email) return { ok: true, email: null };
  if (email.length > 120 || !/^[^@\s<>"]+@[^@\s<>"]+\.[a-z]{2,}$/.test(email)) {
    return { ok: false, erreur: "Adresse e-mail invalide." };
  }
  const [utilisateur, domaine] = email.split("@");
  if (!COURANTS.includes(domaine)) {
    const proche = COURANTS.find((d) => distance(domaine, d) <= (d.length < 8 ? 1 : 2));
    if (proche) return { ok: false, erreur: `Adresse e-mail à vérifier : vouliez-vous dire ${utilisateur}@${proche} ?` };
  }
  return { ok: true, email };
}
