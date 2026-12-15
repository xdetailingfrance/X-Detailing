-- Un site d'intervention se retire sans s'effacer : des rendez-vous passés
-- y renvoient, et une facture doit pouvoir dire où la prestation a eu lieu.
ALTER TABLE "Adresse" ADD COLUMN "actif" BOOLEAN NOT NULL DEFAULT true;

-- Une société se retire de l'Espace Pro sans emporter sa comptabilité.
ALTER TABLE "Entreprise" ADD COLUMN "archiveeLe" TIMESTAMP(3);
ALTER TABLE "Entreprise" ADD COLUMN "archiveePar" TEXT;
CREATE INDEX "Entreprise_archiveeLe_idx" ON "Entreprise"("archiveeLe");

-- Un contrat n'engage que signé des deux côtés.
ALTER TABLE "Contrat" ADD COLUMN "contresigneLe" TIMESTAMP(3);
ALTER TABLE "Contrat" ADD COLUMN "contresignataire" TEXT;
ALTER TABLE "Contrat" ADD COLUMN "contresignatureDataUrl" TEXT;

-- Les clauses de protection : leurs paramètres, qui se négocient, et le
-- texte qu'ils produisent, qui se fige à l'établissement du contrat. Sans
-- ce figement, retoucher le modèle réécrirait un contrat déjà signé.
ALTER TABLE "Contrat" ADD COLUMN "confidentialiteMois" INTEGER NOT NULL DEFAULT 24;
ALTER TABLE "Contrat" ADD COLUMN "nonSollicitationMois" INTEGER NOT NULL DEFAULT 12;
ALTER TABLE "Contrat" ADD COLUMN "penaliteForfaitaire" DECIMAL(10,2);
ALTER TABLE "Contrat" ADD COLUMN "clausesJuridiques" TEXT;
