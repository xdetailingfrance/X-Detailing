-- Espace Pro, migration 1/4 : le socle.
--
-- Additive : aucune colonne existante n'est supprimée ni renommée. Un
-- retour arrière du code laisse la base utilisable.

-- Les trois rôles professionnels. Ils ne sont utilisés par aucune donnée de
-- cette migration : PostgreSQL interdit d'employer une valeur d'énumération
-- dans la transaction qui l'ajoute.
ALTER TYPE "RoleUtilisateur" ADD VALUE IF NOT EXISTS 'PRO_RESPONSABLE';
ALTER TYPE "RoleUtilisateur" ADD VALUE IF NOT EXISTS 'PRO_UTILISATEUR';
ALTER TYPE "RoleUtilisateur" ADD VALUE IF NOT EXISTS 'PRO_COMPTABLE';

CREATE TYPE "StatutEntreprise" AS ENUM ('EN_ATTENTE', 'ACTIVE', 'SUSPENDUE');

CREATE TABLE "Entreprise" (
    "id" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "siret" TEXT NOT NULL,
    "siren" TEXT,
    "raisonSociale" TEXT NOT NULL,
    "formeJuridique" TEXT,
    "codeNaf" TEXT,
    "libelleNaf" TEXT,
    "adresseSiege" TEXT,
    "codePostalSiege" TEXT,
    "villeSiege" TEXT,
    "tvaIntra" TEXT,
    "logoUrl" TEXT,
    "emailFacturation" TEXT,
    "telephone" TEXT,
    "statut" "StatutEntreprise" NOT NULL DEFAULT 'EN_ATTENTE',
    "demo" BOOLEAN NOT NULL DEFAULT false,
    "demande" TEXT,
    "creePar" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Entreprise_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Entreprise_clientId_key" ON "Entreprise"("clientId");
CREATE UNIQUE INDEX "Entreprise_siret_key" ON "Entreprise"("siret");
CREATE INDEX "Entreprise_statut_idx" ON "Entreprise"("statut");
ALTER TABLE "Entreprise" ADD CONSTRAINT "Entreprise_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "Invitation" (
    "id" TEXT NOT NULL,
    "entrepriseId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "role" "RoleUtilisateur" NOT NULL,
    "jetonHash" TEXT NOT NULL,
    "expireLe" TIMESTAMP(3) NOT NULL,
    "utiliseeLe" TIMESTAMP(3),
    "envoyeePar" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Invitation_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Invitation_jetonHash_key" ON "Invitation"("jetonHash");
CREATE INDEX "Invitation_entrepriseId_idx" ON "Invitation"("entrepriseId");
ALTER TABLE "Invitation" ADD CONSTRAINT "Invitation_entrepriseId_fkey" FOREIGN KEY ("entrepriseId") REFERENCES "Entreprise"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Appartenance d'un compte à une société. Nulle = quelqu'un de chez nous.
ALTER TABLE "Utilisateur" ADD COLUMN "nom" TEXT;
ALTER TABLE "Utilisateur" ADD COLUMN "entrepriseId" TEXT;
ALTER TABLE "Utilisateur" ADD COLUMN "notificationsEmail" BOOLEAN NOT NULL DEFAULT true;
CREATE INDEX "Utilisateur_entrepriseId_idx" ON "Utilisateur"("entrepriseId");
ALTER TABLE "Utilisateur" ADD CONSTRAINT "Utilisateur_entrepriseId_fkey" FOREIGN KEY ("entrepriseId") REFERENCES "Entreprise"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Un site d'intervention a un contact et des consignes d'accès.
ALTER TABLE "Adresse" ADD COLUMN "contactSurPlace" TEXT;
ALTER TABLE "Adresse" ADD COLUMN "instructions" TEXT;

-- Le rendez-vous professionnel : son entreprise, qui l'a posé, les
-- informations du jour J, et les montants HT figés.
ALTER TABLE "RendezVous" ADD COLUMN "entrepriseId" TEXT;
ALTER TABLE "RendezVous" ADD COLUMN "reserveParId" TEXT;
ALTER TABLE "RendezVous" ADD COLUMN "pretPour" TEXT;
ALTER TABLE "RendezVous" ADD COLUMN "contactSurPlace" TEXT;
ALTER TABLE "RendezVous" ADD COLUMN "emplacementCles" TEXT;
ALTER TABLE "RendezVous" ADD COLUMN "commentairePro" TEXT;
ALTER TABLE "RendezVous" ADD COLUMN "prixHt" DECIMAL(10,2);
ALTER TABLE "RendezVous" ADD COLUMN "montantTva" DECIMAL(10,2);
ALTER TABLE "RendezVous" ADD COLUMN "tauxTva" DECIMAL(5,4);
CREATE INDEX "RendezVous_entrepriseId_idx" ON "RendezVous"("entrepriseId");
ALTER TABLE "RendezVous" ADD CONSTRAINT "RendezVous_entrepriseId_fkey" FOREIGN KEY ("entrepriseId") REFERENCES "Entreprise"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "RendezVous" ADD CONSTRAINT "RendezVous_reserveParId_fkey" FOREIGN KEY ("reserveParId") REFERENCES "Utilisateur"("id") ON DELETE SET NULL ON UPDATE CASCADE;
