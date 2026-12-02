-- Numérotation séquentielle des factures.
--
-- Les numéros étaient `XD-{année}-{6 derniers caractères de l'identifiant}`,
-- par exemple XD-2026-A3F9C1. Lisible, unique, mais ce n'est pas une
-- séquence : l'article 242 nonies A du CGI impose une numérotation
-- chronologique continue, sans rupture. Un contrôle le relève.
--
-- Un compteur par année, incrémenté dans la même transaction que
-- l'attribution : si l'enregistrement du rendez-vous échoue, le compteur
-- revient en arrière et aucun numéro n'est perdu. Un trou dans la séquence
-- est précisément ce qu'on doit pouvoir expliquer.
--
-- Les factures déjà émises gardent leur ancien numéro : on ne renumérote
-- pas une pièce comptable remise au client. Les deux formes se distinguent
-- à l'œil (A3F9C1 contre 0001), et le changement de système est daté.
CREATE TABLE "CompteurFacture" (
    "annee" INTEGER NOT NULL,
    "dernier" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "CompteurFacture_pkey" PRIMARY KEY ("annee")
);
