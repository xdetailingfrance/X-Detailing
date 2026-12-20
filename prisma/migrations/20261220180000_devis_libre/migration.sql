-- Prix exact fixé par la direction, et devis de société chiffré ligne à ligne
-- sur une durée : ce dernier ne porte ni formule ni catégorie de véhicule.
ALTER TABLE "Devis" ALTER COLUMN "packId" DROP NOT NULL;
ALTER TABLE "Devis" ALTER COLUMN "categorieVehicule" DROP NOT NULL;
ALTER TABLE "Devis" ADD COLUMN "prixNegocie" DECIMAL(10,2);
ALTER TABLE "Devis" ADD COLUMN "dureeMois" INTEGER;
ALTER TABLE "Devis" ADD COLUMN "lignes" JSONB;
ALTER TABLE "Devis" ADD COLUMN "precisions" TEXT;
