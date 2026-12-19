-- Comptes des particuliers, ouverts depuis l'application mobile.
ALTER TYPE "RoleUtilisateur" ADD VALUE 'CLIENT';

CREATE TYPE "UsageCode" AS ENUM ('INSCRIPTION', 'MOT_DE_PASSE');

ALTER TABLE "Utilisateur" ADD COLUMN "clientId" TEXT,
ADD COLUMN "prenom" TEXT,
ADD COLUMN "telephone" TEXT;

CREATE TABLE "CodeCompte" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "usage" "UsageCode" NOT NULL,
    "codeHash" TEXT NOT NULL,
    "donnees" JSONB,
    "essais" INTEGER NOT NULL DEFAULT 0,
    "expireLe" TIMESTAMP(3) NOT NULL,
    "utiliseLe" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CodeCompte_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "CodeCompte_email_createdAt_idx" ON "CodeCompte"("email", "createdAt");
CREATE UNIQUE INDEX "Utilisateur_clientId_key" ON "Utilisateur"("clientId");
ALTER TABLE "Utilisateur" ADD CONSTRAINT "Utilisateur_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE SET NULL ON UPDATE CASCADE;
