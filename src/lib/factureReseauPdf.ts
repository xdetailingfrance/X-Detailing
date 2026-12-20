/** La facture mensuelle de X Detailing à un licencié. */
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { libelleMois } from "@/lib/comptabilite";
import { db } from "@/lib/db";
import { X_DETAILING } from "@/lib/emetteur";
import { ENTREPRISE, MENTIONS_PRO, ventilerTva } from "@/lib/entreprise";
import { formatParis } from "@/lib/heure";
import type { LigneReseau } from "@/lib/partsReseau";

const euros = (n: number) => `${n.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace(/[\u202f\u00a0]/g, " ")} €`;

export async function factureReseauPdf(id: string, licencieId?: string) {
  const f = await db.factureReseau.findFirst({ where: { id, ...(licencieId ? { licencieId } : {}) } });
  if (!f) return null;
  const lignes = f.lignes as unknown as LigneReseau[];
  const client = f.destinataire as unknown as { raisonSociale: string; lignes: string[] };
  const doc = await PDFDocument.create();
  doc.setTitle(`Facture ${f.numero} — ${ENTREPRISE.raisonSociale}`);
  const [normal, gras] = [await doc.embedFont(StandardFonts.Helvetica), await doc.embedFont(StandardFonts.HelveticaBold)];
  const [noir, gris] = [rgb(0.1, 0.1, 0.12), rgb(0.42, 0.42, 0.47)];
  const M = 48, D = 595.28 - M;
  let page = doc.addPage([595.28, 841.89]), y = 793;
  const ecrire = (texte: string, o: { x?: number; droite?: number; taille?: number; fort?: boolean; pale?: boolean } = {}) => {
    const police = o.fort ? gras : normal, size = o.taille ?? 9;
    page.drawText(texte, { x: o.droite != null ? o.droite - police.widthOfTextAtSize(texte, size) : (o.x ?? M), y, size, font: police, color: o.pale ? gris : noir });
  };
  const descendre = (n: number) => {
    y -= n;
    if (y < 60) [page, y] = [doc.addPage([595.28, 841.89]), 790];
  };
  ecrire(X_DETAILING.raisonSociale, { taille: 15, fort: true });
  ecrire("FACTURE", { droite: D, pale: true });
  descendre(16);
  ecrire(f.numero, { droite: D, taille: 13, fort: true });
  for (const l of X_DETAILING.lignes) {
    ecrire(l, { taille: 8, pale: true });
    descendre(11);
  }
  ecrire(`Émise le ${formatParis(f.createdAt, { dateStyle: "long" })}`, { droite: D, taille: 8, pale: true });
  descendre(24);
  ecrire(client.raisonSociale, { fort: true, taille: 10 });
  descendre(13);
  for (const l of client.lignes) {
    ecrire(l, { taille: 8, pale: true });
    descendre(11);
  }
  descendre(14);
  ecrire(`Part X Detailing sur vos lavages, ${libelleMois(f.mois)}`, { taille: 12, fort: true });
  descendre(22);
  const colonnes = { facture: 120, ville: 235, total: 410, taux: 455 };
  const entete = () => {
    ecrire("DATE", { taille: 7.5, pale: true });
    ecrire("FACTURE CLIENT", { x: colonnes.facture, taille: 7.5, pale: true });
    ecrire("VILLE", { x: colonnes.ville, taille: 7.5, pale: true });
    ecrire("LAVAGE TTC", { droite: colonnes.total, taille: 7.5, pale: true });
    ecrire("TAUX", { droite: colonnes.taux, taille: 7.5, pale: true });
    ecrire("PART TTC", { droite: D, taille: 7.5, pale: true });
  };
  entete();
  for (const l of lignes) {
    descendre(16);
    ecrire(l.date.split("-").reverse().join("/"));
    ecrire(l.facture, { x: colonnes.facture });
    ecrire(l.ville.slice(0, 24), { x: colonnes.ville });
    ecrire(euros(l.total), { droite: colonnes.total });
    ecrire(`${Math.round(l.taux * 1000) / 10} %`, { droite: colonnes.taux });
    ecrire(euros(l.part), { droite: D });
  }
  descendre(28);
  const ttc = f.totalTtc.toNumber(), deja = f.dejaPreleve.toNumber(), reste = Math.round((ttc - deja) * 100) / 100;
  const tva = ventilerTva(ttc);
  const total = (nom: string, valeur: string, fort = false) => {
    ecrire(nom, { droite: D - 100, fort, pale: !fort });
    ecrire(valeur, { droite: D, fort });
    descendre(15);
  };
  if (tva?.assujetti) {
    total("Total HT", euros(tva.ht));
    total(`TVA ${Math.round(tva.taux * 100)} %`, euros(tva.tva));
  }
  total("Total TTC", euros(ttc), true);
  if (deja > 0) total("Déjà retenu sur les paiements en ligne", `- ${euros(deja)}`);
  total(reste >= 0 ? "Reste à régler" : "À vous reverser", euros(Math.abs(reste)), true);
  descendre(14);
  for (const l of [
    tva ? (tva.assujetti ? "" : tva.mention) : "",
    reste > 0 ? `Règlement par virement à réception.${ENTREPRISE.iban ? ` IBAN ${ENTREPRISE.iban}${ENTREPRISE.bic ? ` · BIC ${ENTREPRISE.bic}` : ""}` : ""}` : "",
    MENTIONS_PRO.escompte,
    "Retard de paiement : pénalités au taux de trois fois le taux d'intérêt légal et indemnité forfaitaire de 40 €.",
  ].filter(Boolean)) {
    ecrire(l, { taille: 7.5, pale: true });
    descendre(10);
  }
  return { nom: `${f.numero}.pdf`, octets: await doc.save() };
}
