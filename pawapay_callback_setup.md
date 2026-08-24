# Callbacks pawaPay sandbox — Cotisation+

Le 15 août 2026, les callbacks sandbox ont été configurés dans **PawaPay Dashboard → Developers → Callback URLs** pour les deux flux exploités par Cotisation+ :

| Flux | URL configurée |
| --- | --- |
| Dépôts | `https://3000-i6e2jmnwau7yjbz953fo4-b54c0ca7.us2.manus.computer/api/pawapay/callback` |
| Payouts | `https://3000-i6e2jmnwau7yjbz953fo4-b54c0ca7.us2.manus.computer/api/pawapay/payout-callback` |

Le tableau de bord pawaPay a confirmé l’enregistrement avec le message « Callback URLs have been changed successfully ». Les callbacks Réfunds et Checkouts n’ont pas été modifiés, car ils sont associés à un autre flux applicatif.

Pour la production, ces URLs devront être remplacées par les URLs HTTPS du domaine Cotisation+ publié, puis vérifiées par un dépôt et un payout de contrôle. Les endpoints réalisent une relecture du statut pawaPay avant toute mise à jour locale, et les handlers sont conçus pour être idempotents.

## Références et contrôles effectués

La documentation officielle pawaPay précise que les callbacks sont configurés au niveau du Dashboard et que, sans callback, la consultation de statut reste nécessaire. Elle recommande un endpoint HTTPS public, idempotent, répondant `200 OK`, ainsi qu’une relecture de statut pour traiter les notifications de manière défensive.

| Contrôle | Résultat |
| --- | --- |
| Renvoi d’un callback de dépôt finalisé via `POST /v2/deposits/resend-callback/{depositId}` | Commande acceptée par l’API sandbox pour le dépôt `64461780-2625-4296-bb9f-0dfeaf72669f`. |
| Accessibilité du handler de dépôt Cotisation+ | Appel public `POST /api/pawapay/callback` avec ce dépôt : réponse `200` et `{ "received": true }`. |
| Réconciliation payout automatisée | Test Vitest du callback `/api/pawapay/payout-callback` : récupération du statut fournisseur et mise à jour de retrait validées. |

Un payout sandbox **COMPLETED** de 100 RWF vers MTN Rwanda a été retrouvé dans le Dashboard le 14 août 2026. Le premier essai de renvoi avec l’identifiant financier affiché (`b25386f6-5cff-489a-8681-e13c7470cc90`) a été refusé `NOT_FOUND` par l’API de renvoi : cet identifiant n’est donc pas le `payoutId` API attendu. Le détail a ensuite fourni le `payoutId` exact `6e93c079-d573-4af8-b42c-bff30d4ba813` ; après renvoi depuis pawaPay, le Dashboard a confirmé **« Callback successfully delivered »** le 15 août 2026 à 13:11:07. Cette confirmation prouve la livraison effective du callback payout au handler Cotisation+ configuré.

La recherche des dépôts sandbox a confirmé notamment le dépôt Cotisation+ de **1 000 000 XOF** finalisé le 14 août 2026 à 19:56:41 sur MTN MoMo Côte d’Ivoire. Son détail est utilisé pour vérifier de la même manière la livraison effective du callback de dépôt.

Le détail du dépôt `64461780-2625-4296-bb9f-0dfeaf72669f` confirme désormais **« Callback successfully delivered »** le 15 août 2026 à 13:06:27. Avec la confirmation de payout, les deux flux critiques pawaPay — dépôt et payout — disposent donc d’une preuve de livraison effective vers les callbacks Cotisation+ sandbox.

## Portée du contrôle de destination

À l’enregistrement d’une destination, Cotisation+ interroge `predict-provider` de pawaPay. Cette vérification confirme la cohérence entre le MSISDN international, le pays et l’opérateur Mobile Money sélectionnés. Elle ne prouve pas juridiquement que l’organisateur est propriétaire du portefeuille ; l’acceptation finale par le fournisseur lors du payout, ainsi que le contrôle explicite de l’administrateur avant envoi, restent les mécanismes appliqués par Cotisation+.

Références officielles : [Getting started — configuration des callbacks](https://docs.pawapay.io/getting_started), [Implementation considerations — callbacks et relecture de statut](https://docs.pawapay.io/implementation), [Resend deposit callback V2](https://docs.pawapay.io/v2/api-reference/deposits/resend-deposit-callback), [Resend payout callback V2](https://docs.pawapay.io/v2/api-reference/payouts/resend-payout-callback).
