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

L'e-mail « en route » part au départ, avec la notification (voir plus bas) ;
aucun SMS à ce moment-là.

### Parcours à l'image de la vidéo du client

L'habillage a changé depuis (voir plus bas), le parcours reste. On parcourt les formules et on choisit son créneau sans compte : il n'est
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

### Un seul système de design, façon Uber

Remplace l'habillage de la vidéo, pour toutes les personnes qui ouvrent
l'application (client, opérateur, direction, pro).

- `mobile/src/lib/theme.ts` : une palette (noir, blanc, gris), trois rayons.
  Le violet est un accent (direct, promotion, état en cours), jamais un bouton.
- Police du système, sans fichier embarqué : SF Pro sur iPhone, qui passe
  d'elle-même à la coupe Display dès 20 points, Roboto sur Android. La licence
  d'Apple interdit d'embarquer SF Pro ailleurs.
- `mobile/src/ui/base.tsx` : une action noire par écran, les autres en gris ;
  des lignes à même la page plutôt que des cartes ; un choix se cerne de noir.
- Plus de dégradé, de halo, ni de petites capitales. Le logo, dessiné pour un
  fond noir, garde toujours le sien.

### Notifications sur le téléphone

`src/lib/push.ts` envoie, `src/lib/notificationsRdv.ts` choisit qui et quoi.
Chaque envoi s'écrit aussi dans la liste de l'application (la cloche) : sans
autorisation, ou si l'envoi échoue, rien n'est perdu.

- Client : réservé, rappel, opérateur attribué, déplacé, annulé, en route,
  tout près (moins de 800 m, une fois), sur place, mot de l'opérateur, voiture
  prête, solde à régler, terminé.
- Opérateur : rendez-vous confié, retiré, déplacé, annulé, solde payé, et sa
  tournée du lendemain. Jamais un montant de chiffre d'affaires.
- Direction : réservation en ligne, devis accepté ou payé. Espace Pro : les
  mêmes messages que sur le site.
- Ni adresse ni téléphone dans le texte : il s'affiche écran verrouillé.
- Une réservation n'est annoncée qu'une fois l'acompte payé.
- L'autorisation se demande sur un bouton, jamais au lancement, et se coupe
  depuis le profil. Aucun message publicitaire : il faudrait un accord séparé.
- Un téléphone appartient au dernier compte connecté (`AppareilMobile`) ; la
  déconnexion et un nouveau mot de passe l'oublient.
- Les envois passent par Expo, puis Apple. Il faut une clé APNs, créée par
  `eas build`, et une nouvelle version de l'application. Android attend Firebase.

### Fonctions ajoutées pour le client

Refaire un lavage déjà rempli, choisir parmi ses véhicules, ajouter le
rendez-vous au calendrier, comparer avant et après, partager une photo, et se
faire rappeler dans un, deux ou trois mois. Ce rappel est posé par le client sur
son téléphone ; le serveur n'en sait rien.

### Une demande alerte les laveurs, le patron d'abord

`src/lib/alertes.ts`. Une réservation en ligne dont l'acompte est payé ne
s'attribue plus toute seule dès que deux laveurs au moins sont libres dans la
zone : elle leur est proposée, et le premier qui accepte l'emporte.

- Le patron (compte OWNER, sinon le laveur hors sous-licence) est prévenu
  seul pendant `AVANCE_MINUTES` (4). Refus ou silence : les autres le sont.
- L'attente tient dans `after()`. S'il est coupé, la prochaine visite de
  l'application élargit l'alerte, et le cron du soir relance.
- Le texte donne la ville, la date et la formule. L'adresse et le téléphone
  n'apparaissent qu'une fois le lavage accepté.
- Un laveur sans l'application reçoit un e-mail.
- Téléphone, devis et Espace Pro gardent l'attribution automatique.

### Les camions disponibles

`src/lib/laveursDisponibles.ts`. Le laveur se déclare disponible depuis son
accueil, pour une heure. Le client voit sa position arrondie au kilomètre, sans
nom ; jamais s'il est chez lui ou en mission. Aucun camion : rien ne s'affiche.
Ne pas être déclaré n'empêche pas de recevoir les demandes.

### Créer depuis l'application

Devis, promotions, sociétés et contrats pro se créent dans l'espace direction,
par les mêmes routes que le site. Une facture naît toujours d'une prestation
clôturée, pour garder une numérotation sans trou : l'application l'ouvre et
l'envoie, et mène sinon à la création du rendez-vous.

### L'acompte est bloqué, puis débité à l'acceptation

`src/lib/paiement.ts`, `src/lib/delaiReponse.ts`. Stripe bloque les 10 % sur la
carte (`capture_method: manual`). `acompteStatut` passe alors à `AUTORISE` et la
réservation reste `EN_ATTENTE`.

- Un laveur accepte, ou la direction affecte quelqu'un : l'acompte est débité
  (`PAYE`) et le rendez-vous confirmé. Même un laveur seul doit accepter : plus
  d'attribution automatique quand le paiement en ligne est actif.
- Personne avant `reponseAvant` : annulation, blocage levé (`LIBERE`), client et
  direction prévenus. Délai réglable dans Paramètres, 2 h par défaut ; une
  demande passée entre 20 h et 8 h attend au moins jusqu'à 10 h ; la réponse
  tombe toujours avant le lavage. Un rappel part une heure avant.
- Le client peut renoncer sans frais tant que personne n'a accepté.
- Le minuteur : l'hébergement ne réveille le site que deux fois par jour. Une
  page de paiement que personne ne reçoit est créée chez Stripe, et son
  expiration appelle le webhook à l'heure dite. **L'événement
  `checkout.session.expired` doit être coché** dans Stripe. `rattraperRetards`
  (visites et cron du soir) sert de filet, et reprend un débit manqué.

### Code promo, adresse d'abord, villes demandées

- `src/lib/codePromo.ts` : XAPP15, −15 % sur la première réservation dans
  l'application, jusqu'au 15 janvier 2027 inclus. Il s'applique sur le prix déjà
  en promotion, options comprises, hors déplacement. Arrêt dans Promotions.
- L'application demande l'adresse en premier. Hors zone, on laisse son e-mail et
  sa commune (`InscriptionAttente`), lus dans Opérateurs ; rien n'est payé.
- `/confidentialite` : à tenir à jour avec chaque donnée ou prestataire nouveau.

### Prix libres et devis de société

`src/lib/devisSociete.ts`. Le prix d'un rendez-vous ou d'un devis se saisit
librement, options et déplacement compris ; sinon l'écran montre le prix remisé
avant de créer. Un devis de société additionne des lignes (nombre de passages,
prix HT de la ligne entière) sur une durée, sans acompte. Accepté, il se
transforme en contrat dans Espaces Pro.

### Le violet dans l'application

`mobile/src/lib/theme.ts`. Violet : l'action principale de l'écran, la
progression, les interrupteurs, les promotions. Un choix fait reste noir.

## Réseau de licenciés (20 décembre 2026)

Sans secteur du réseau, rien de ce qui suit n'agit : Bordeaux garde son
fonctionnement, son équipe et ses factures.

- **Secteurs** (`src/lib/reseau.ts`). Un secteur du réseau est un ensemble de
  communes ; le code INSEE est la clé, une commune n'a donc qu'un secteur. Les
  communes du terrain de X Detailing sont refusées (`terrainMaison`). Un secteur
  n'ouvre que lorsque `obstacles()` est vide : licencié actif, prix au kilomètre
  réglé, compte Stripe prêt. Avant, l'adresse mène à la liste d'attente.
- **Demandes.** Elles ne vont qu'au licencié du secteur. Refus ou silence : la
  direction est prévenue, l'équipe de Bordeaux n'est pas sollicitée.
- **Argent** (`src/lib/connect.ts`). Encaissement direct : le client paie sur le
  compte Stripe du licencié, et Stripe verse sa part à X Detailing
  (`application_fee_amount`), seule somme qui entre chez elle. Frais Stripe,
  remboursements et contestations sont au licencié. Tout appel à Stripe pour un
  de ces paiements doit viser son compte (`surCompte`).
  - Un remboursement ne rend pas la part tout seul : à décider au cas par cas.
  - Le licencié est maître de son compte : un événement venu de là ne vaut que
    pour un lavage dont l'argent va à ce compte (`webhook/licencies`).
  - Fermé tant que `STRIPE_CONNECT` ne vaut pas 1 et que le second webhook
    (`STRIPE_WEBHOOK_SECRET_CONNECT`) n'est pas déclaré.
- **Part.** Taux par licencié, sur le prix TTC, figé à la clôture. L'interrupteur
  général de commission ne la coupe pas.
- **Factures.** Le client reçoit une facture au nom du licencié (suite
  `L001-2026-…`). Chaque début de mois, X Detailing facture sa part (`RES-…`),
  avec ce qui a déjà été retenu. Les sociétés sous contrat restent facturées par
  X Detailing, où que soit le lavage ; la rémunération du licencié pour ces
  lavages n'est pas calculée.
- **Dossiers** (`src/lib/licencies.ts`). Candidature sur `/licence`, page non
  référencée et accessible depuis la connexion de l'application. La direction
  valide, confie un secteur et fixe la part. Assurance : rappel à 30 et 7 jours,
  suspension automatique à l'expiration.
- **Droit `reseau`** : OWNER seul.

À faire valider hors du code : TVA et factures par le comptable ; contrat de
licence, document d'information à remettre vingt jours avant signature et mandat
de facturation par un avocat.
