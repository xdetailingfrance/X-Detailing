# Journal des étapes

## Étape 1 — Fondations : base de données, heure de Paris, rôles, audit

### Ce qui a été développé

- **Base PostgreSQL réelle** à la place du magasin en mémoire : schéma
  complet (`prisma/schema.prisma`, migration `socle`), accès et conversions
  dans `src/lib/db.ts`. Toutes les pages, routes et Lola lisent et
  écrivent en base.
- **Intégrité des données** :
  - verrou optimiste sur les rendez-vous (une modification concurrente
    n'écrase rien, réponse 409) ;
  - historique des RDV et des devis en ajout seul ;
  - réservation en ligne sous verrou par journée : deux clients ne peuvent
    pas prendre le même créneau ;
  - paiements Stripe idempotents (retour client et webhook simultanés :
    un seul enregistrement, un seul SMS).
- **Heure de Paris** partout (`src/lib/heure.ts`) : créneaux, plannings,
  SMS, Lola, écrans, y compris sur un serveur en UTC.
- **Rôles** : directeur, responsable, commercial, opérateur, comptable,
  avec permissions centralisées (`src/lib/permissions.ts`), vérifiées par
  `src/proxy.ts` (convention Next 16, remplace `middleware.ts`).
- **Journal d'audit** (`JournalAudit`, `/back-office/journal`) : connexions,
  paiements, tarifs, affectations, annulations, créations.
- **Données de démonstration séparées** : catalogue réel (`npm run
  db:catalogue`) et démo (`npm run db:demo`, identifiants `demo-…`,
  suppression en une commande). Script de création de vrais comptes.
- **Corrections** :
  - l'acompte des devis était « payé » par un bouton de simulation : il
    passe désormais par Stripe Checkout, sinon il reste à régler ;
  - les finances comptaient tous les acomptes comme encaissés : seuls ceux
    validés par Stripe le sont ;
  - le montant restant dû côté opérateur et client ne déduit l'acompte que
    s'il a été payé ;
  - réservation : choisir une heure sans cliquer sur le jour proposé par
    défaut laissait l'étape des coordonnées vide ;
  - le back-office ne peut plus forcer un statut de terrain (en route,
    photos…) hors du workflow opérateur.
- **Tests automatisés** (`npm test`, 18 tests) contre une vraie base.

### Fichiers principaux

`prisma/schema.prisma`, `prisma/migrations/*_socle`, `prisma/catalogue.ts`,
`prisma/seedData.ts`, `prisma/seed.ts`, `scripts/creer-utilisateur.ts`,
`src/lib/{db,types,heure,audit,permissions,queries,rendezVous,clients,devis,sms,paiement,workflow,affectation,disponibilites,lola,lolaOutils}.ts`,
`src/proxy.ts`, toutes les routes `src/app/api/**` et pages du back-office,
de l'espace opérateur, du suivi et des devis, `tests/*.test.ts`.

### Tests effectués

- Lint, typage, build de production.
- `npm test` : 18 tests réussis (heure de Paris et changements d'heure,
  prix et quantités, créneaux, verrou optimiste, historique, réservation
  simultanée, paiement idempotent, workflow avec photos et signatures,
  permissions, outils de Lola).
- Navigateur (iPhone 14 et ordinateur) : réservation complète avec
  options, retour arrière sans perte, enregistrement en base à la bonne
  heure, SMS de confirmation.
- Stripe (serveur Stripe simulé localement) : paiement réussi, annulation,
  retour falsifié refusé ; webhook signé (mauvaise signature refusée,
  non-payé ignoré, rejeu sans doublon, acompte de devis).
- Connexion réelle avec chacun des 5 rôles : accès et refus vérifiés sur
  chaque rubrique et sur l'API.
- Les 20 pages répondent sans erreur.

### Intégrations qui attendent des identifiants

- `DATABASE_URL` (obligatoire), `SESSION_SECRET` et `DISABLE_AUTH=false`.
- Stripe (clés + webhook), Twilio, Claude : inchangés, facultatifs.

### Prochaine étape

Phase 3 bis : design system sombre premium, navigation en 18 rubriques,
tableau de bord du directeur (CA facturé / encaissé / à recevoir distincts,
filtres par période, opérateur, prestation et source).

## Étape 2 — Back-office : navigation, thème et tableau de bord du directeur

### Ce qui a été développé

- **Navigation en 18 rubriques** groupées (Pilotage, Commercial,
  Opérations, Argent, Outils), avec pictogrammes, bouton « Nouvelle
  réservation », menu en tiroir sur téléphone. Chaque rubrique n'apparaît
  qu'avec la permission du rôle (vérifiée aussi côté serveur).
- **Thème sombre premium** (noir, anthracite, accents violets) : panneaux,
  cartes statistiques, champs.
- **Vue d'ensemble du directeur** sur les données réelles :
  - argent : CA réservé, CA réalisé, encaissé vérifié (Stripe), espèces et
    carte déclarées par les opérateurs, reste à recevoir, dépenses du mois,
    résultat et coût pub par réservation marqués « Estimation »,
    trésorerie « banque non connectée » ;
  - activité : réservations du jour, à venir, sans opérateur, opérateurs
    actifs, prestations terminées, devis envoyés, taux de transformation,
    leads Meta « non connecté » ;
  - graphique CA réservé / réalisé sur 12 semaines, 12 mois ou 5 ans
    (infobulle, légende, vue tableau, couleurs validées pour les
    daltoniens) ;
  - filtres : période (jour, semaine, mois, année, personnalisée),
    opérateur, prestation, source ; repliés sur téléphone.
  Les montants ne sont visibles qu'avec la permission « finances ».
- **Nouvelles rubriques opérationnelles** : Réservations (liste filtrable,
  appel en un clic), Interventions (signatures, photos, paiement de chaque
  dossier), Automatisations (règles en service, état, envois sur 30 jours),
  Lola IA (plein écran), Paramètres (catalogue, journal d'audit, état des
  intégrations, comptes).
- **Rubriques à venir** (CRM, Leads Meta, GPS, Facturation, Dépenses,
  Marketing, Rapports) : page qui décrit le module, sa phase et ce qu'il
  faut fournir pour l'activer — aucune donnée fictive.

### Tests effectués

- `npm test` : 20 tests réussis (2 nouveaux sur les indicateurs : les cinq
  notions d'argent ne se confondent pas ; bornes de période en heure de
  Paris).
- Lint, typage, build ; les 14 nouvelles pages répondent sans erreur.
- Connexion réelle : le commercial ne voit aucun montant et n'accède ni à
  la facturation ni aux paramètres ; le directeur voit tout.
- Captures ordinateur (1440 × 900) et iPhone 14 vérifiées.

### Prochaine étape

Phase 4 : CRM et pipeline commercial, devis express en 30 secondes (PDF,
envoi SMS/e-mail, relances), préparation de la réception des leads Meta.

## Application mobile iOS et Android (18 décembre 2026)

Une seule application Expo (`mobile/`), trois espaces selon le compte :
opérateur, direction, Espace Pro. Elle appelle ce serveur et ne refait
aucune règle métier. Mode d'emploi : [`mobile/README.md`](../../mobile/README.md).

### Côté serveur

- Session par jeton (`/api/auth/mobile`, 30 jours). Le compte est relu à
  chaque appel : désactivation ou changement de mot de passe coupent l'accès.
- Lectures dédiées : `/api/operateur/tournee`, `/api/direction/*`,
  `/api/pro/mobile/*`, sous les mêmes permissions que les pages du site.
- `RendezVous.degatsConstates` : dégâts relevés avant la signature d'arrivée.
- Corrigé : un lien de paiement qui n'avait pas pu partir restait noté
  « envoyé » dans le dossier.

### Écarts avec les maquettes

Absents de l'application, plutôt que simulés : Tap to Pay, carte et durée
d'arrivée intégrées (Waze ou Plans s'ouvre), notifications poussées,
messagerie, réglage des relances, codes promo, avis Google, demandes de
devis.

Différents : couleurs du planning par opérateur (aucun « camion » en base) ;
photos demandées mais non bloquantes, comme sur le site ; facture pro par
prestation et non mensuelle.

## Espace client dans l'application (18 décembre 2026)

Un particulier crée son compte, réserve, paie l'acompte et retrouve ses
lavages. Écrans : `mobile/src/app/client/`, entrée par `bienvenue.tsx`.

- Compte : rôle `CLIENT`, créé seulement après un code envoyé par e-mail
  (15 minutes, 5 essais, 4 envois par heure). Ce rôle n'atteint que
  `/api/client/*`, et aucun autre rôle n'y accède (`src/proxy.ts`).
- Historique : les lavages réservés avec le compte, et ceux d'une fiche dont
  l'e-mail est exactement celui qui a été vérifié. Un même numéro de téléphone
  n'ouvre rien : il n'est pas vérifié.
- Conséquence sur le site : une réservation ne rejoint plus une fiche au même
  numéro si celle-ci porte une autre adresse e-mail. Elle en ouvre une nouvelle.
- Réservation : mêmes règles que le site (`src/lib/reservationEnLigne.ts`),
  acompte sur la page Stripe. Le résultat est relu chez Stripe, jamais déduit
  du retour dans l'application.
- Après paiement, déplacer ou annuler passe par un appel.
- Supprimer son compte efface l'accès, pas les factures ni les dossiers.

### Suivi en direct

`mobile/src/app/client/suivi/[id].tsx` : carte, tracé de la route, heure
d'arrivée estimée, puis étapes (sur place, lavage, terminé). Relevé toutes les
8 secondes tant que l'écran est ouvert.

- La position n'est rendue que pendant le trajet, au client concerné
  (`src/lib/suiviTrajet.ts`, commun avec la page de suivi du site). L'itinéraire
  vient de l'IGN et ne se recalcule que si la position a changé.
- Carte Plans d'Apple sur iPhone. Sur Android, Google Maps exige une clé : la
  carte y est remplacée par un message tant qu'elle n'est pas configurée.
- Après le lavage : une note de 1 à 5 (une seule fois), puis l'avis Google,
  proposé quelle que soit la note.

À venir : notifications sur le téléphone (compte Apple activé requis). L'e-mail
« en route » part déjà ; aucun SMS à ce moment-là.

### Parcours à l'image de la vidéo du client

Habillage propre au particulier (`cc`, `policeClient`, `HabillageClient` dans
`mobile/src/lib/theme.ts`) ; les espaces opérateur, direction et Pro gardent le
leur. On parcourt les formules et on choisit son créneau sans compte : il n'est
demandé qu'au moment de payer.

- Le jour J en cinq étapes : départ, trajet, sur place (photos, dégâts,
  signature), prestation (gestes cochés, mots de l'opérateur), fin (avant/après,
  solde, note).
- L'opérateur alimente cet écran : ses coches et un mot au client partent par
  `POST /api/operateur/rendez-vous/[id]/direct`, et chaque photo s'envoie dès
  qu'elle est prise. Migration `direct_client`.
- Le pourcentage est une estimation au temps écoulé, plafonnée à 99 %.
- Le solde se règle par carte dans l'application (page Stripe, 30 minutes) ou
  sur place. Si les deux arrivent, le dossier l'écrit à son historique
  (`SOLDE_PAYE_EN_TROP` au journal) : le remboursement se fait dans Stripe.
- La note moyenne de l'opérateur n'apparaît qu'à partir de 3 avis.

Vus dans la vidéo et non repris, faute d'existence réelle : boutons de
démonstration, créneaux d'une heure (les départs sont ceux du site), rappel à
deux mois, paiement sans contact sur le téléphone de l'opérateur.
