-- Espace Pro, migration 3/4 : la vie de la facture après son émission.
--
-- Un professionnel règle par virement à échéance : la facture vit après
-- avoir été émise (à payer, en retard, partiellement payée, payée), ce qui
-- n'existait pas pour un particulier qui paie sur place.

CREATE TYPE "StatutPaiementFacture" AS ENUM ('A_PAYER', 'EN_RETARD', 'PARTIEL', 'PAYEE');

ALTER TABLE "RendezVous" ADD COLUMN "dateEcheance" DATE;
ALTER TABLE "RendezVous" ADD COLUMN "statutPaiement" "StatutPaiementFacture";

-- Un versement par ligne : une facture peut être payée en plusieurs fois,
-- et un total réécrit perdrait le détail.
CREATE TABLE "PaiementFacture" (
    "id" TEXT NOT NULL,
    "rendezVousId" TEXT NOT NULL,
    "montant" DECIMAL(10,2) NOT NULL,
    "date" DATE NOT NULL,
    "moyen" TEXT NOT NULL,
    "reference" TEXT,
    "saisiPar" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PaiementFacture_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "PaiementFacture_rendezVousId_idx" ON "PaiementFacture"("rendezVousId");
ALTER TABLE "PaiementFacture" ADD CONSTRAINT "PaiementFacture_rendezVousId_fkey" FOREIGN KEY ("rendezVousId") REFERENCES "RendezVous"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "NotificationPro" (
    "id" TEXT NOT NULL,
    "utilisateurId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "titre" TEXT NOT NULL,
    "corps" TEXT,
    "lien" TEXT,
    "lu" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "NotificationPro_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "NotificationPro_utilisateurId_lu_idx" ON "NotificationPro"("utilisateurId", "lu");
ALTER TABLE "NotificationPro" ADD CONSTRAINT "NotificationPro_utilisateurId_fkey" FOREIGN KEY ("utilisateurId") REFERENCES "Utilisateur"("id") ON DELETE CASCADE ON UPDATE CASCADE;
