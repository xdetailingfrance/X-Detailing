-- Espace Pro, migration 4/4 : le confort.
--
-- Deux réglages qui touchent le calcul des créneaux. Tous deux sont neutres
-- tant qu'on ne les règle pas : le parcours particulier ne change pas le
-- jour du déploiement.

-- Temps de route réservé entre deux rendez-vous à des adresses
-- différentes. Zéro par défaut : le calcul reste exactement l'actuel.
ALTER TABLE "Reglages" ADD COLUMN "tamponTrajetMinutes" INTEGER NOT NULL DEFAULT 0;

-- Créneaux que seuls les professionnels peuvent prendre (ex. tous les
-- lundis matin). Table vide par défaut : aucun créneau n'est retiré aux
-- particuliers tant que la direction n'en réserve pas un.
CREATE TABLE "PlageReserveePro" (
    "id" TEXT NOT NULL,
    "jourSemaine" INTEGER NOT NULL,
    "heure" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PlageReserveePro_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "PlageReserveePro_jourSemaine_heure_key" ON "PlageReserveePro"("jourSemaine", "heure");
