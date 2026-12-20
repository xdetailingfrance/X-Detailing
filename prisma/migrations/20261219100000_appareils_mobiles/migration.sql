-- Téléphones qui reçoivent les notifications de l'application.
CREATE TABLE "AppareilMobile" (
    "id" TEXT NOT NULL,
    "jeton" TEXT NOT NULL,
    "plateforme" TEXT NOT NULL,
    "utilisateurId" TEXT NOT NULL,
    "dernierRecu" TEXT,
    "vuAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AppareilMobile_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AppareilMobile_jeton_key" ON "AppareilMobile"("jeton");
CREATE INDEX "AppareilMobile_utilisateurId_idx" ON "AppareilMobile"("utilisateurId");

ALTER TABLE "AppareilMobile" ADD CONSTRAINT "AppareilMobile_utilisateurId_fkey" FOREIGN KEY ("utilisateurId") REFERENCES "Utilisateur"("id") ON DELETE CASCADE ON UPDATE CASCADE;
