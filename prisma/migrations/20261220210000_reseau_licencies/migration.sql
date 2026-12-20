-- Réseau : secteurs par commune, licenciés, parts X Detailing, facture mensuelle.
CREATE TYPE "StatutLicencie" AS ENUM ('EN_ATTENTE', 'ACTIF', 'SUSPENDU', 'REFUSE');
CREATE TYPE "StatutJuridique" AS ENUM ('AUTO_ENTREPRENEUR', 'SOCIETE');

CREATE TABLE "Licencie" (
    "id" TEXT NOT NULL,
    "numero" SERIAL NOT NULL,
    "prenom" TEXT NOT NULL,
    "nom" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "telephone" TEXT NOT NULL,
    "dateNaissance" DATE NOT NULL,
    "raisonSociale" TEXT NOT NULL,
    "statutJuridique" "StatutJuridique" NOT NULL,
    "siret" TEXT NOT NULL,
    "assujettiTva" BOOLEAN NOT NULL,
    "numeroTva" TEXT,
    "adresse" TEXT NOT NULL,
    "codePostal" TEXT NOT NULL,
    "ville" TEXT NOT NULL,
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "assuranceChemin" TEXT,
    "assuranceExpireLe" DATE,
    "villeSouhaitee" TEXT,
    "message" TEXT,
    "statut" "StatutLicencie" NOT NULL DEFAULT 'EN_ATTENTE',
    "valideLe" TIMESTAMP(3),
    "stripeCompteId" TEXT,
    "stripePret" BOOLEAN NOT NULL DEFAULT false,
    "accesJetonHash" TEXT,
    "accesExpireLe" TIMESTAMP(3),
    "operateurId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Licencie_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Licencie_numero_key" ON "Licencie"("numero");
CREATE UNIQUE INDEX "Licencie_siret_key" ON "Licencie"("siret");
CREATE UNIQUE INDEX "Licencie_stripeCompteId_key" ON "Licencie"("stripeCompteId");
CREATE UNIQUE INDEX "Licencie_accesJetonHash_key" ON "Licencie"("accesJetonHash");
CREATE UNIQUE INDEX "Licencie_operateurId_key" ON "Licencie"("operateurId");
ALTER TABLE "Licencie" ADD CONSTRAINT "Licencie_operateurId_fkey" FOREIGN KEY ("operateurId") REFERENCES "Operateur"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Un secteur existant reste à X Detailing : « reseau » est faux par défaut.
ALTER TABLE "Secteur" ADD COLUMN "reseau" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "licencieId" TEXT,
ADD COLUMN "kmOfferts" DOUBLE PRECISION NOT NULL DEFAULT 10,
ADD COLUMN "prixKm" DECIMAL(6,2);
ALTER TABLE "Secteur" ADD CONSTRAINT "Secteur_licencieId_fkey" FOREIGN KEY ("licencieId") REFERENCES "Licencie"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- La clé est le code INSEE : une commune ne peut pas être dans deux secteurs.
CREATE TABLE "SecteurCommune" (
    "codeInsee" TEXT NOT NULL,
    "nom" TEXT NOT NULL,
    "codesPostaux" TEXT[],
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "secteurId" TEXT NOT NULL,

    CONSTRAINT "SecteurCommune_pkey" PRIMARY KEY ("codeInsee")
);
CREATE INDEX "SecteurCommune_secteurId_idx" ON "SecteurCommune"("secteurId");
ALTER TABLE "SecteurCommune" ADD CONSTRAINT "SecteurCommune_secteurId_fkey" FOREIGN KEY ("secteurId") REFERENCES "Secteur"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "FactureReseau" (
    "id" TEXT NOT NULL,
    "numero" TEXT NOT NULL,
    "licencieId" TEXT NOT NULL,
    "mois" TEXT NOT NULL,
    "destinataire" JSONB NOT NULL,
    "lignes" JSONB NOT NULL,
    "totalTtc" DECIMAL(10,2) NOT NULL,
    "dejaPreleve" DECIMAL(10,2) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FactureReseau_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "FactureReseau_numero_key" ON "FactureReseau"("numero");
CREATE UNIQUE INDEX "FactureReseau_licencieId_mois_key" ON "FactureReseau"("licencieId", "mois");
ALTER TABLE "FactureReseau" ADD CONSTRAINT "FactureReseau_licencieId_fkey" FOREIGN KEY ("licencieId") REFERENCES "Licencie"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "RendezVous" ADD COLUMN "licencieId" TEXT,
ADD COLUMN "stripeDestination" TEXT,
ADD COLUMN "partPrelevee" DECIMAL(10,2) NOT NULL DEFAULT 0,
ADD COLUMN "emetteur" JSONB,
ADD COLUMN "factureReseauId" TEXT;
CREATE INDEX "RendezVous_licencieId_idx" ON "RendezVous"("licencieId");
ALTER TABLE "RendezVous" ADD CONSTRAINT "RendezVous_licencieId_fkey" FOREIGN KEY ("licencieId") REFERENCES "Licencie"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "RendezVous" ADD CONSTRAINT "RendezVous_factureReseauId_fkey" FOREIGN KEY ("factureReseauId") REFERENCES "FactureReseau"("id") ON DELETE SET NULL ON UPDATE CASCADE;
