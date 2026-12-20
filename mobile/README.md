# Application X Detailing (iOS et Android)

Expo SDK 58, expo-router, TypeScript. L'espace affiché dépend du compte :

| Compte | Espace |
| --- | --- |
| Opérateur | `src/app/operateur` : tournée, trajet, contrôle, prestation, encaissement |
| Directeur, responsable, commercial, comptable | `src/app/direction`, selon les permissions |
| Société cliente | `src/app/pro` : relevé, réservation, factures |
| Particulier | `src/app/client` : réservation, acompte, suivi en direct, solde, historique, compte |

Les comptes sont ceux du site, sauf celui du particulier : il le crée dans
l'application, avec un code reçu par e-mail. Sans `BREVO_API_KEY`, un serveur
de développement écrit ce code dans son terminal. Toute la logique métier reste sur le serveur
(dossier parent) : l'application lit et envoie, elle ne calcule ni prix ni
facture.

## Développer

```bash
npm install
npm run verifier      # typage et lint
EXPO_PUBLIC_API_URL=http://<ip-du-mac>:3000 npx expo start
```

Sans `EXPO_PUBLIC_API_URL`, l'application parle à `https://www.xdetailing.fr`.
Le suivi de position en arrière-plan ne fonctionne pas dans Expo Go : il faut
une version de développement (`eas build --profile development`).

`npx expo export --platform web` sert seulement à contrôler les écrans :
photos, position et stockage sécurisé n'existent que sur téléphone.

Les notifications envoyées par le serveur n'arrivent ni dans Expo Go ni dans le
navigateur : il faut une version fabriquée par EAS.

## Publier

1. Mettre le site en ligne d'abord : l'application a besoin de ses nouvelles
   routes et des migrations `degats_constates`, `comptes_clients`,
   `direct_client` et `appareils_mobiles`.
2. `npx eas-cli build --profile preview` pour un essai interne.
3. `npx eas-cli build --profile production`, puis `npx eas-cli submit`.

Notifications : au premier `eas build` iOS, accepter la création de la clé
« Push Notifications ». Sur Android, il faudra une clé Firebase (FCM).

Il faut un compte Expo, un compte Apple Developer et un compte Google Play
au nom de X Detailing. L'identifiant `fr.xdetailing.app` (`app.json`) devient
définitif à la première publication.

Position : partagée du départ à l'arrivée uniquement, à la demande de
l'opérateur. Les deux magasins demandent de le justifier à la soumission.
