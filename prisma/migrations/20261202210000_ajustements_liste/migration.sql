-- Un rendez-vous peut porter PLUSIEURS corrections de montant, de signes
-- opposés et pour des raisons différentes : « temps supplémentaire +21 € »
-- et « cuirs non traités −25 € » sur la même prestation.
--
-- La colonne unique posée ce matin remplaçait la correction précédente à
-- chaque saisie : la seconde raison effaçait la première, et la facture
-- n'en montrait qu'une. Une liste conserve chaque ligne avec son motif,
-- ce qui est exactement ce qu'un comptable doit pouvoir lire.
--
-- Chaque entrée : { "montant": number, "motif": string, "poseAt": ISO }.
ALTER TABLE "RendezVous" ADD COLUMN "ajustements" JSONB NOT NULL DEFAULT '[]';

-- Report des corrections déjà saisies, s'il y en a.
UPDATE "RendezVous"
SET "ajustements" = jsonb_build_array(
      jsonb_build_object(
        'montant', "supplementMontant",
        'motif', COALESCE("supplementMotif", 'Supplément'),
        'poseAt', to_char(COALESCE("updatedAt", now()) AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
      )
    )
WHERE "supplementMontant" <> 0;

ALTER TABLE "RendezVous" DROP COLUMN "supplementMontant",
DROP COLUMN "supplementMotif";
