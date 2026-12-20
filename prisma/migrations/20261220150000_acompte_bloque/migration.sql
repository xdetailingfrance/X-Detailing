-- Acompte bloqué à la réservation, débité à l'acceptation seulement.
ALTER TYPE "StatutAcompte" ADD VALUE 'AUTORISE';
ALTER TYPE "StatutAcompte" ADD VALUE 'LIBERE';

ALTER TABLE "RendezVous" ADD COLUMN "reponseAvant" TIMESTAMP(3),
ADD COLUMN "codePromo" TEXT;
ALTER TABLE "AlerteLavage" ADD COLUMN "relanceeAt" TIMESTAMP(3);
ALTER TABLE "Reglages" ADD COLUMN "delaiAcceptationMinutes" INTEGER NOT NULL DEFAULT 120;

CREATE INDEX "RendezVous_acompteStatut_reponseAvant_idx" ON "RendezVous"("acompteStatut", "reponseAvant");

CREATE TABLE "CodePromo" (
    "code" TEXT NOT NULL,
    "pourcent" DECIMAL(5,2) NOT NULL,
    "fin" TIMESTAMP(3),
    "premiereReservation" BOOLEAN NOT NULL DEFAULT true,
    "actif" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CodePromo_pkey" PRIMARY KEY ("code")
);
-- Lancement du 1er janvier : jusqu'au 15 janvier 2027 inclus, heure de Paris.
INSERT INTO "CodePromo" ("code", "pourcent", "fin") VALUES ('XAPP15', 15, '2027-01-15 23:00:00');

CREATE TABLE "InscriptionAttente" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "ville" TEXT NOT NULL,
    "codePostal" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InscriptionAttente_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "InscriptionAttente_email_codePostal_ville_key" ON "InscriptionAttente"("email", "codePostal", "ville");
