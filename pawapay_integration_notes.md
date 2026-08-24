# Intégration pawaPay sandbox

L’intégration utilisera l’API pawaPay sandbox à l’adresse `https://api.sandbox.pawapay.io` avec le jeton Bearer sécurisé côté serveur. Une contribution ne sera comptabilisée qu’après un statut final `COMPLETED` confirmé, jamais au seul accusé d’acceptation de l’initiation.

Chaque demande de dépôt possédera un UUID unique, conservé avant l’appel API pour assurer l’idempotence. Les statuts `ACCEPTED`, `PROCESSING` et `IN_RECONCILIATION` resteront en attente ; `COMPLETED` rendra la contribution visible dans le total ; `FAILED` conservera la raison de l’échec sans modifier le total. Les callbacks pawaPay devront être idempotents et un contrôle de statut sera disponible afin de gérer les transactions dont le retour réseau est incertain.

| Sujet | Décision d’intégration | Source officielle |
| --- | --- | --- |
| Base sandbox | `https://api.sandbox.pawapay.io` | [Démarrer avec pawaPay](https://docs.pawapay.io/v2/docs/how_to_start) |
| Authentification | Jeton Bearer stocké côté serveur | [Démarrer avec pawaPay](https://docs.pawapay.io/v2/docs/how_to_start) |
| Dépôt | `POST /v2/deposits` avec un `depositId` UUID idempotent | [Initier un dépôt](https://docs.pawapay.io/v2/api-reference/deposits/initiate-deposit) |
| Statut final | Callback puis vérification `GET /v2/deposits/{depositId}` | [Vérifier un dépôt](https://docs.pawapay.io/v2/api-reference/deposits/check-deposit-status) |
| Tests | Numéros sandbox dédiés, sans fonds réels | [Numéros de test](https://docs.pawapay.io/v2/docs/test_numbers) |

## Validation sandbox réalisée

Un dépôt simulé de **1 XOF** a été initié sur le numéro Orange Money Côte d’Ivoire de test prévu pour un résultat réussi. La demande a été acceptée puis le contrôle de statut a renvoyé `FOUND` avec un statut final `COMPLETED`. Aucun fonds réel ni aucune collecte publique n’ont été affectés.

Un second dépôt simulé de **1 XOF** a été exécuté avec le numéro Orange Money Côte d’Ivoire officiel `2250734567030`, prévu pour un refus. L’API a répondu `ACCEPTED`, puis `FOUND` avec le statut final `FAILED`, le code `PAYMENT_NOT_APPROVED` et le motif d’annulation de l’autorisation par le client. Les tests métier et UI couvrent désormais la persistance de ce motif, son affichage au contributeur, l’action « Réessayer » et l’absence de création d’une contribution.

## Offre Association pawaPay

L’offre Association est réglée par une demande Mobile Money pawaPay de **5 000 FCFA**. Le renouvellement est volontaire et manuel : aucune nouvelle demande n’est initiée sans une autorisation Mobile Money de l’organisateur. Ce modèle s’appuie sur les dépôts asynchrones pawaPay, dont les statuts `COMPLETED` et `FAILED` doivent être confirmés avant toute activation. La période d’accès d’un mois n’est activée qu’après `COMPLETED`; elle se prolonge à partir de l’échéance existante lorsqu’un accès actif est renouvelé.

Le parcours a été validé dans le sandbox avec le numéro Orange Money Côte d’Ivoire officiel `2250734567890` : une demande de **5 000 XOF** a été acceptée puis confirmée `COMPLETED`. Aucun fonds réel ni accès de production n’ont été affectés.

Le scénario de refus Association a également été validé avec le numéro Orange Money Côte d’Ivoire officiel `2250734567030` : la demande de **5 000 XOF** a été acceptée puis a atteint `FAILED` avec le code `PAYMENT_NOT_APPROVED`. L’interface affiche le motif fourni, ne donne aucun accès Association et propose de recommencer.

## Extension multi-pays

pawaPay expose une configuration active authentifiée par `GET /v2/active-conf?operationType=DEPOSIT`. Elle est la source de vérité pour les pays, opérateurs, devises, limites de montant, disponibilité et mécanismes d’autorisation réellement activés sur le compte. Elle doit être préférée à une liste de fournisseurs figée, car la couverture activée diffère entre un compte sandbox et un compte de production.

Le compte sandbox Cotisation+ a retourné les marchés de dépôt suivants lors du contrôle du 14 août 2026 : `BEN`, `BFA`, `CIV`, `CMR`, `COD`, `COG`, `GHA`, `KEN`, `MOZ`, `MWI`, `RWA`, `SEN`, `SLE`, `TZA`, `UGA` et `ZMB`. Les pays et opérateurs effectivement proposés dans l’interface seront chargés depuis cette réponse, limitée aux fournisseurs dont le dépôt est `OPERATIONAL`.

Les opérateurs à autorisation par redirection ou préautorisation nécessitent un flux différent du code PIN standard. La page de paiement pawaPay (`POST /v2/paymentpage`) fournit un parcours redirigé compatible avec tous les pays et fournisseurs activés et permet de fixer le montant ainsi que le pays. Le statut final reste vérifié par callback ou par consultation du dépôt.

### Sources officielles

- [Configuration active pawaPay V2](https://docs.pawapay.io/v2/api-reference/toolkit/active-configuration)
- [Fournisseurs et devises pawaPay V2](https://docs.pawapay.io/v2/docs/providers)
- [Page de paiement pawaPay V2](https://docs.pawapay.io/v2/docs/payment_page)
