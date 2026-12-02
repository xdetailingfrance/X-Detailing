-- Supplément encaissé en fin de prestation : temps additionnel, état du
-- véhicule pire qu'annoncé, geste du client.
--
-- Stocké à part et non fondu dans prixTotal : la facture reconstruit la
-- ligne de prestation en retranchant options et déplacement du total. Sans
-- colonne dédiée, un supplément de 21 € ferait afficher « Lavage intérieur
-- 120 € » au lieu du tarif réel plus son supplément — un client qui compare
-- avec le devis ne s'y retrouverait pas, et le comptable non plus.
--
-- Le motif est obligatoire côté applicatif : une facture corrigée sans
-- raison écrite ne se défend pas devant un client ni un contrôle.
ALTER TABLE "RendezVous" ADD COLUMN "supplementMontant" DECIMAL(10,2) NOT NULL DEFAULT 0,
ADD COLUMN "supplementMotif" TEXT;
