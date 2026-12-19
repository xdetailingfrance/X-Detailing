-- Ce que le client suit en direct pendant sa prestation.
ALTER TABLE "RendezVous" ADD COLUMN "etapesFaites" TEXT[] DEFAULT ARRAY[]::TEXT[];

CREATE TABLE "MessagePrestation" (
    "id" TEXT NOT NULL,
    "rendezVousId" TEXT NOT NULL,
    "texte" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MessagePrestation_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "MessagePrestation_rendezVousId_createdAt_idx" ON "MessagePrestation"("rendezVousId", "createdAt");
ALTER TABLE "MessagePrestation" ADD CONSTRAINT "MessagePrestation_rendezVousId_fkey" FOREIGN KEY ("rendezVousId") REFERENCES "RendezVous"("id") ON DELETE CASCADE ON UPDATE CASCADE;
