-- Promotions : une remise datée sur le tarif d'une formule.
--
-- La grille PackTarif n'est pas touchée : le prix plein reste la référence
-- affichée barrée, et l'opération s'arrête d'elle-même à sa date de fin.
CREATE TYPE "TypeRemise" AS ENUM ('POURCENT', 'MONTANT');

CREATE TABLE "Promotion" (
    "id" TEXT NOT NULL,
    "packId" TEXT,
    "nom" TEXT NOT NULL,
    "mention" TEXT,
    "type" "TypeRemise" NOT NULL,
    "valeur" DECIMAL(10,2) NOT NULL,
    "debut" TIMESTAMP(3),
    "fin" TIMESTAMP(3),
    "actif" BOOLEAN NOT NULL DEFAULT true,
    "creePar" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Promotion_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "Promotion_packId_idx" ON "Promotion"("packId");

ALTER TABLE "Promotion" ADD CONSTRAINT "Promotion_packId_fkey"
    FOREIGN KEY ("packId") REFERENCES "Pack"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Figées sur le rendez-vous : une promotion terminée doit continuer
-- d'expliquer la facture qu'elle a remisée.
ALTER TABLE "RendezVous" ADD COLUMN "promotionNom" TEXT;
ALTER TABLE "RendezVous" ADD COLUMN "promotionMontant" DECIMAL(10,2) NOT NULL DEFAULT 0;
