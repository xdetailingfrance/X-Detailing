-- Lien à usage unique pour que le laveur choisisse son mot de passe.
ALTER TABLE "Operateur" ADD COLUMN "accesJetonHash" TEXT,
ADD COLUMN "accesExpireLe" TIMESTAMP(3);

CREATE UNIQUE INDEX "Operateur_accesJetonHash_key" ON "Operateur"("accesJetonHash");
