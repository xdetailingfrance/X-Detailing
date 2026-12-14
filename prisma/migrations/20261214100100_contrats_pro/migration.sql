-- Espace Pro, migration 2/4 : les contrats et leurs grilles de prix.
--
-- Le contrat pilote les prix et les règles d'un espace. Il est versionné :
-- un avenant crée une version, l'ancienne reste lisible, et les
-- rendez-vous déjà pris gardent la leur — donc leur prix.

CREATE TYPE "StatutContrat" AS ENUM ('BROUILLON', 'EN_TEST', 'ENVOYE', 'ACTIF', 'SUSPENDU', 'TERMINE');
CREATE TYPE "ModeValidationRdv" AS ENUM ('AUTOMATIQUE', 'MANUELLE');
CREATE TYPE "ModeFacturation" AS ENUM ('PAR_PRESTATION');

CREATE TABLE "Contrat" (
    "id" TEXT NOT NULL,
    "entrepriseId" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "dateDebut" DATE NOT NULL,
    "dateFin" DATE,
    "dureeMois" INTEGER,
    "tacitReconduction" BOOLEAN NOT NULL DEFAULT false,
    "preavisJours" INTEGER NOT NULL DEFAULT 30,
    "exclusivite" BOOLEAN NOT NULL DEFAULT false,
    "perimetreExclusivite" TEXT,
    "clauseExclusivite" TEXT,
    "remiseDureePourcent" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "finTest" DATE,
    "modeValidation" "ModeValidationRdv" NOT NULL DEFAULT 'AUTOMATIQUE',
    "delaiMinHeures" INTEGER NOT NULL DEFAULT 24,
    "horizonJours" INTEGER NOT NULL DEFAULT 21,
    "annulationGratuiteHeures" INTEGER NOT NULL DEFAULT 12,
    "annulationPourcent" INTEGER NOT NULL DEFAULT 0,
    "modeFacturation" "ModeFacturation" NOT NULL DEFAULT 'PAR_PRESTATION',
    "releveMensuel" BOOLEAN NOT NULL DEFAULT true,
    "echeanceJours" INTEGER NOT NULL DEFAULT 30,
    "tauxTva" DECIMAL(5,4) NOT NULL DEFAULT 0.2,
    "volumeMensuel" INTEGER,
    "tamponTrajetMinutes" INTEGER NOT NULL DEFAULT 0,
    "statut" "StatutContrat" NOT NULL DEFAULT 'BROUILLON',
    "signeLe" TIMESTAMP(3),
    "signataire" TEXT,
    "signatureDataUrl" TEXT,
    "signatureChemin" TEXT,
    "creePar" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Contrat_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Contrat_entrepriseId_version_key" ON "Contrat"("entrepriseId", "version");
CREATE INDEX "Contrat_entrepriseId_idx" ON "Contrat"("entrepriseId");
ALTER TABLE "Contrat" ADD CONSTRAINT "Contrat_entrepriseId_fkey" FOREIGN KEY ("entrepriseId") REFERENCES "Entreprise"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Une ligne par prestation : prix HT, et la durée qui bloque le créneau.
-- Catégorie nulle = le même prix pour toutes les catégories de véhicule.
CREATE TABLE "TarifContrat" (
    "id" TEXT NOT NULL,
    "contratId" TEXT NOT NULL,
    "packId" TEXT NOT NULL,
    "categorie" "CategorieVehicule",
    "prixHt" DECIMAL(10,2) NOT NULL,
    "dureeMinutes" INTEGER NOT NULL,
    "actif" BOOLEAN NOT NULL DEFAULT true,
    CONSTRAINT "TarifContrat_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "TarifContrat_contratId_idx" ON "TarifContrat"("contratId");
ALTER TABLE "TarifContrat" ADD CONSTRAINT "TarifContrat_contratId_fkey" FOREIGN KEY ("contratId") REFERENCES "Contrat"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TarifContrat" ADD CONSTRAINT "TarifContrat_packId_fkey" FOREIGN KEY ("packId") REFERENCES "Pack"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "SupplementContrat" (
    "id" TEXT NOT NULL,
    "contratId" TEXT NOT NULL,
    "libelle" TEXT NOT NULL,
    "prixHt" DECIMAL(10,2) NOT NULL,
    "actif" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SupplementContrat_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "SupplementContrat_contratId_idx" ON "SupplementContrat"("contratId");
ALTER TABLE "SupplementContrat" ADD CONSTRAINT "SupplementContrat_contratId_fkey" FOREIGN KEY ("contratId") REFERENCES "Contrat"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Le contrat sous lequel le rendez-vous a été réservé : c'est lui qui
-- explique son prix, même si la grille change ensuite.
ALTER TABLE "RendezVous" ADD COLUMN "contratId" TEXT;
ALTER TABLE "RendezVous" ADD CONSTRAINT "RendezVous_contratId_fkey" FOREIGN KEY ("contratId") REFERENCES "Contrat"("id") ON DELETE SET NULL ON UPDATE CASCADE;
