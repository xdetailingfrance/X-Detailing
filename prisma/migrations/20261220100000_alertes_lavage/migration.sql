-- Réservations proposées aux laveurs de la zone, et laveurs disponibles.
ALTER TABLE "Operateur" ADD COLUMN "dispoLatitude" DOUBLE PRECISION,
ADD COLUMN "dispoLongitude" DOUBLE PRECISION,
ADD COLUMN "dispoAt" TIMESTAMP(3);

CREATE TABLE "AlerteLavage" (
    "rendezVousId" TEXT NOT NULL,
    "prioritaireId" TEXT,
    "elargirAt" TIMESTAMP(3) NOT NULL,
    "elargieAt" TIMESTAMP(3),
    "refus" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AlerteLavage_pkey" PRIMARY KEY ("rendezVousId")
);

CREATE INDEX "AlerteLavage_elargieAt_elargirAt_idx" ON "AlerteLavage"("elargieAt", "elargirAt");

ALTER TABLE "AlerteLavage" ADD CONSTRAINT "AlerteLavage_rendezVousId_fkey" FOREIGN KEY ("rendezVousId") REFERENCES "RendezVous"("id") ON DELETE CASCADE ON UPDATE CASCADE;
