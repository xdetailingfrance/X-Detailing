-- Jours et créneaux où un opérateur ne travaille pas.
CREATE TABLE "Indisponibilite" (
    "id" TEXT NOT NULL,
    "operateurId" TEXT NOT NULL,
    "jour" DATE NOT NULL,
    "heure" TEXT,
    "motif" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Indisponibilite_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "Indisponibilite_operateurId_jour_idx" ON "Indisponibilite"("operateurId", "jour");
CREATE INDEX "Indisponibilite_jour_idx" ON "Indisponibilite"("jour");

-- Deux fois le même blocage n'a pas de sens. Postgres considère deux NULL
-- comme distincts : sans COALESCE, une journée entière pourrait être posée
-- autant de fois qu'on clique.
CREATE UNIQUE INDEX "Indisponibilite_operateur_jour_heure_key"
    ON "Indisponibilite"("operateurId", "jour", COALESCE("heure", '*'));

ALTER TABLE "Indisponibilite" ADD CONSTRAINT "Indisponibilite_operateurId_fkey"
    FOREIGN KEY ("operateurId") REFERENCES "Operateur"("id") ON DELETE CASCADE ON UPDATE CASCADE;
