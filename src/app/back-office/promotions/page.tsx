import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getSession } from "@/lib/session";
import { aLaPermission } from "@/lib/permissions";
import { EnTete, Section } from "@/components/backoffice/ui";
import { etatPromotion, meilleurePromotion, mentionPromotion } from "@/lib/promotions";
import { listerPromotions } from "@/lib/queries";
import { titrePrestation } from "@/lib/prestationsPubliques";
import NouvellePromotion from "./NouvellePromotion";
import CodesPromo from "./CodesPromo";
import ListePromotions from "./ListePromotions";

export const dynamic = "force-dynamic";

/**
 * Promotions.
 *
 * Une opération se prépare ici et s'applique d'elle-même, à la date dite,
 * sur le site comme à la réservation : le prix remisé vient du même calcul
 * que la facture (src/lib/rendezVous.ts).
 */
export default async function PromotionsPage() {
  const session = await getSession();
  if (!session || !aLaPermission(session.role, "tarifs")) redirect("/back-office");

  const [packs, promotions, codes, utilises] = await Promise.all([
    db.pack.findMany({ where: { actif: true }, include: { tarifs: true }, orderBy: { createdAt: "asc" } }),
    listerPromotions(),
    db.codePromo.findMany({ orderBy: { createdAt: "desc" } }),
    db.rendezVous.groupBy({ by: ["codePromo"], where: { codePromo: { not: null }, statut: { not: "ANNULE" } }, _count: true }),
  ]);
  const maintenant = new Date();
  const actives = promotions.filter((p) => etatPromotion(p, maintenant) === "EN_COURS");
  const formules = packs.map((p) => {
    const prixMin = p.tarifs.length > 0 ? Math.min(...p.tarifs.map((t) => t.prix.toNumber())) : null;
    // Ce que le tarif le plus bas vaut aujourd'hui : l'aperçu d'une
    // nouvelle remise doit en tenir compte, sans quoi il annoncerait un
    // prix que la promotion déjà en cours empêche d'atteindre.
    const retenue = prixMin === null ? null : meilleurePromotion(prixMin, actives, p.id, maintenant);
    return {
      id: p.id,
      nom: titrePrestation(p.id, p.nom),
      prixMin,
      prixActuel: retenue?.prix ?? null,
      promoActuelle: retenue?.promotion.nom ?? null,
    };
  });
  const lignes = promotions.map((p) => ({
    id: p.id,
    nom: p.nom,
    mention: mentionPromotion(p),
    formule: p.packId ? (formules.find((f) => f.id === p.packId)?.nom ?? p.pack ?? "Formule retirée") : "Toutes les formules",
    valeur: p.valeur,
    type: p.type,
    debut: p.debut ? p.debut.toISOString() : null,
    fin: p.fin ? p.fin.toISOString() : null,
    actif: p.actif,
    etat: etatPromotion(p, maintenant),
  }));
  const enCours = lignes.filter((l) => l.etat === "EN_COURS");

  return (
    <div className="flex flex-col gap-8">
      <EnTete
        titre="Promotions"
        sousTitre={
          enCours.length > 0
            ? `${enCours.length} opération${enCours.length > 1 ? "s" : ""} en cours : ${enCours.map((l) => l.nom).join(", ")}`
            : "Aucune opération en cours. Le site affiche les tarifs pleins."
        }
      />

      <Section
        titre="Nouvelle opération"
        aide="Le prix remisé s'affiche aussitôt sur le site, prix plein barré à côté."
      >
        <NouvellePromotion formules={formules} />
      </Section>

      <Section titre="Opérations" aide="Les rendez-vous déjà pris gardent le prix qui leur a été annoncé.">
        <ListePromotions lignes={lignes} />
      </Section>

      {codes.length > 0 && (
        <Section titre="Codes promo" aide="La remise s'ajoute à l'opération en cours, hors frais de déplacement.">
          <CodesPromo
            codes={codes.map((c) => ({
              code: c.code,
              pourcent: c.pourcent.toNumber(),
              fin: c.fin?.toISOString() ?? null,
              premiereReservation: c.premiereReservation,
              actif: c.actif,
              expire: c.fin !== null && c.fin <= maintenant,
              utilisations: utilises.find((u) => u.codePromo === c.code)?._count ?? 0,
            }))}
          />
        </Section>
      )}
    </div>
  );
}
