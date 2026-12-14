-- Espace Pro : d'où vient le rendez-vous.
--
-- Dans sa propre migration parce que PostgreSQL interdit d'employer une
-- valeur d'énumération dans la transaction qui l'ajoute : la réservation
-- professionnelle, elle, s'en servira dès la suivante.
ALTER TYPE "SourceRendezVous" ADD VALUE IF NOT EXISTS 'ESPACE_PRO';
