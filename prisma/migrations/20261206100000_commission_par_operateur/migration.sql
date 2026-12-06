-- Commission de licence : un taux par opérateur, et figé sur la prestation.
--
-- Le taux était écrit en dur à 18 % dans la page Finances et appliqué à
-- TOUTES les prestations, y compris celles réalisées par le gérant
-- lui-même. Une licence ne se prélève pas sur son propre travail : les
-- chiffres de commission étaient donc faux, à la hausse.
--
-- `sousLicence` distingue l'exploitant d'un opérateur sous licence. Le
-- gérant qui lave lui-même ne doit rien à personne.
ALTER TABLE "Operateur" ADD COLUMN "sousLicence" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN "tauxCommission" DECIMAL(5,4) NOT NULL DEFAULT 0.18;

-- Réglages généraux, une seule ligne. Le verrou garantit qu'il n'y en a
-- jamais deux : deux lignes de réglages, c'est deux vérités.
CREATE TABLE "Reglages" (
    "verrou" INTEGER NOT NULL DEFAULT 1,
    "commissionActive" BOOLEAN NOT NULL DEFAULT true,
    "tauxCommissionDefaut" DECIMAL(5,4) NOT NULL DEFAULT 0.18,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Reglages_pkey" PRIMARY KEY ("verrou"),
    CONSTRAINT "Reglages_une_seule_ligne" CHECK ("verrou" = 1)
);
INSERT INTO "Reglages" ("verrou") VALUES (1);

-- Taux et montant FIGÉS à la clôture de la prestation.
--
-- Sans eux, changer le taux demain recalculerait toutes les commissions
-- passées : les rapports d'un mois clos changeraient après coup, ce qui
-- est exactement ce qu'une comptabilité ne doit pas faire.
ALTER TABLE "RendezVous" ADD COLUMN "tauxCommission" DECIMAL(5,4),
ADD COLUMN "commissionMontant" DECIMAL(10,2);
