-- Rubrique Comptabilité : transmettre un mois entier au comptable.
--
-- Les factures clients se reconstruisent depuis les rendez-vous : rien à
-- stocker. Les factures fournisseurs, elles, arrivent de l'extérieur
-- (produits, matériel, carburant, assurances) et n'existent nulle part dans
-- le système — il faut les déposer.
CREATE TABLE "FactureFournisseur" (
    "id" TEXT NOT NULL,
    "fournisseur" TEXT NOT NULL,
    -- Référence portée par la facture du fournisseur, telle quelle.
    "reference" TEXT,
    "date" DATE NOT NULL,
    "montantTtc" DECIMAL(10,2) NOT NULL,
    "categorie" TEXT NOT NULL,
    -- Emplacement dans le stockage privé, et nom d'origine du fichier.
    "chemin" TEXT NOT NULL,
    "nomFichier" TEXT NOT NULL,
    "typeMime" TEXT NOT NULL,
    "deposePar" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "FactureFournisseur_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "FactureFournisseur_date_idx" ON "FactureFournisseur"("date");

-- Historique des exports : savoir ce qui a déjà été transmis, et quand.
-- Un export reste reproductible — on en regénère un quand des pièces
-- arrivent en retard — mais la trace de l'envoi précédent demeure.
CREATE TABLE "ExportComptable" (
    "id" TEXT NOT NULL,
    -- Mois exporté, au format AAAA-MM.
    "mois" TEXT NOT NULL,
    -- CLIENTS, FOURNISSEURS ou TOUT.
    "perimetre" TEXT NOT NULL,
    "nbFacturesClients" INTEGER NOT NULL DEFAULT 0,
    "nbFacturesFournisseurs" INTEGER NOT NULL DEFAULT 0,
    "totalClients" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "totalFournisseurs" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "generePar" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ExportComptable_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "ExportComptable_mois_idx" ON "ExportComptable"("mois");
