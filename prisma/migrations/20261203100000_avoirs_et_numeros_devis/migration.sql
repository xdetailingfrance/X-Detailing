-- Trois séries de numérotation au lieu d'une.
--
-- Le compteur ne servait qu'aux factures. Les avoirs et les devis exigent
-- chacun leur propre séquence continue : mélanger un avoir dans la suite des
-- factures y créerait un numéro qui ne correspond à aucune vente.
--
-- La table est généralisée plutôt que dupliquée en trois : une colonne
-- « serie », et la clé primaire devient (serie, annee).
ALTER TABLE "CompteurFacture" ADD COLUMN "serie" TEXT NOT NULL DEFAULT 'FACTURE';
ALTER TABLE "CompteurFacture" DROP CONSTRAINT "CompteurFacture_pkey";
ALTER TABLE "CompteurFacture" ADD CONSTRAINT "CompteurFacture_pkey" PRIMARY KEY ("serie", "annee");
ALTER TABLE "CompteurFacture" RENAME TO "Compteur";
ALTER TABLE "Compteur" RENAME CONSTRAINT "CompteurFacture_pkey" TO "Compteur_pkey";
ALTER TABLE "Compteur" ALTER COLUMN "serie" DROP DEFAULT;

-- Avoir : document qui annule tout ou partie d'une facture émise.
--
-- Une facture remise au client ne se supprime ni ne se corrige en silence ;
-- l'annuler se fait par un avoir, lui-même numéroté en séquence continue.
-- Le numéro de la facture annulée est COPIÉ et non référencé : il doit
-- rester lisible même si le dossier évolue ensuite.
CREATE TABLE "Avoir" (
    "id" TEXT NOT NULL,
    "numero" TEXT NOT NULL,
    "rendezVousId" TEXT NOT NULL,
    "numeroFacture" TEXT NOT NULL,
    "montant" DECIMAL(10,2) NOT NULL,
    "motif" TEXT NOT NULL,
    "emisPar" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Avoir_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Avoir_numero_key" ON "Avoir"("numero");
CREATE INDEX "Avoir_rendezVousId_idx" ON "Avoir"("rendezVousId");
ALTER TABLE "Avoir" ADD CONSTRAINT "Avoir_rendezVousId_fkey"
  FOREIGN KEY ("rendezVousId") REFERENCES "RendezVous"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Numéro de devis, attribué à l'envoi : un brouillon jamais envoyé ne doit
-- pas consommer de numéro, sous peine de trouer la séquence.
ALTER TABLE "Devis" ADD COLUMN "numeroDevis" TEXT;
CREATE UNIQUE INDEX "Devis_numeroDevis_key" ON "Devis"("numeroDevis");
