-- Les heures de départ, jusqu'ici écrites en dur dans le code.
CREATE TABLE "CreneauHoraire" (
    "id" TEXT NOT NULL,
    "jourSemaine" INTEGER NOT NULL,
    "heure" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CreneauHoraire_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "CreneauHoraire_jourSemaine_heure_key" ON "CreneauHoraire"("jourSemaine", "heure");
CREATE INDEX "CreneauHoraire_jourSemaine_idx" ON "CreneauHoraire"("jourSemaine");

-- La grille historique, recopiée telle quelle : 8h30, 11h30 et 15h du lundi
-- au vendredi, 9h et 12h le samedi, 10h le dimanche. Sans cette amorce, la
-- table vide fermerait le site le jour du déploiement.
INSERT INTO "CreneauHoraire" ("id", "jourSemaine", "heure")
SELECT gen_random_uuid()::text, j, h
FROM (VALUES (1), (2), (3), (4), (5)) AS semaine(j),
     (VALUES ('08:30'), ('11:30'), ('15:00')) AS heures(h);

INSERT INTO "CreneauHoraire" ("id", "jourSemaine", "heure")
SELECT gen_random_uuid()::text, 6, h FROM (VALUES ('09:00'), ('12:00')) AS heures(h);

INSERT INTO "CreneauHoraire" ("id", "jourSemaine", "heure") VALUES (gen_random_uuid()::text, 0, '10:00');
