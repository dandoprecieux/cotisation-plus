# Audit complémentaire — règlement des fonds et paiements multi-devises

**Date :** 14 août 2026  
**Périmètre :** collecte Mobile Money pawaPay, conversion de devises, règlement à l’organisateur et paiements sortants.

## Lacune identifiée

Le premier audit couvrait correctement l’encaissement d’une contribution, le renouvellement Association et les commissions. Il ne couvrait pas suffisamment le **cycle de trésorerie** : où les fonds sont conservés après un dépôt, dans quelle devise ils sont disponibles, et comment ils sont remis à l’organisateur. Cette lacune est confirmée : la version actuelle de Cotisation+ ne contient ni registre de soldes, ni demande de règlement, ni mécanisme de versement à l’organisateur.

## Ce que fait pawaPay

Un dépôt alimente le portefeuille marchand pawaPay correspondant au pays et à la devise du paiement. Un paiement sortant (`payout`) peut ensuite envoyer un montant du portefeuille pays pawaPay vers le portefeuille Mobile Money d’un bénéficiaire, après une confirmation finale asynchrone. Les frais de payout sont débités du portefeuille marchand et un payout échoué retourne les fonds réservés dans ce portefeuille.[1]

Le règlement de ce portefeuille vers la société marchande est distinct d’un payout à un organisateur. pawaPay prévoit un règlement local ou transfrontalier vers le compte bancaire déclaré lors de l’ouverture du compte marchand, sur demande ou selon un cycle convenu. Les délais dépendent du pays, de la devise et de la destination.[2] [3]

La configuration active sandbox consultée le 14 août 2026 confirme des destinations de payout Mobile Money dans `BEN`, `BFA`, `CIV`, `CMR`, `COD`, `COG`, `GHA`, `KEN`, `MOZ`, `MWI`, `RWA`, `SEN`, `SLE`, `TZA`, `UGA` et `ZMB`. L’interface devra néanmoins demander cette configuration en temps réel : seul le compte de production de Cotisation+ déterminera les pays, portefeuilles et plafonds finalement disponibles.

> La documentation pawaPay indique qu’il n’existe pas de transfert transfrontalier automatisé entre les portefeuilles pays d’un compte marchand. La consolidation implique un règlement vers un compte bancaire, une conversion ou un transfert bancaire, puis un préfinancement du portefeuille cible avant un nouveau payout.[3]

## Conséquence pour Cotisation+

Le fonctionnement attendu ne peut pas être seulement « le client paie dans sa devise, puis l’organisateur reçoit automatiquement en FCFA ». Pour être exact et traçable, la plateforme doit conserver, pour chaque contribution, la devise d’encaissement, le montant brut, le taux de change et sa source, le montant converti, les frais de paiement, la commission Cotisation+, le montant net et le portefeuille pawaPay source.

| Étape | Fonctionnement requis | État actuel |
|---|---|---|
| Contribution multi-pays | Pays, opérateur, devise et limites issus de la configuration active pawaPay | À implémenter |
| Conversion | Devis affiché avant paiement et taux verrouillé avec source traçable | À concevoir avec un fournisseur de change ou une règle opérationnelle validée |
| Solde de collecte | Grand livre par devise et équivalent de référence | À implémenter |
| Vérification organisateur | Identité, destination Mobile Money ou compte bancaire, règles de conformité | À implémenter |
| Demande de règlement | Approbation, anti-fraude, plafonds et période d’attente | À implémenter |
| Payout Mobile Money | Débit d’un portefeuille pawaPay préfinancé puis suivi `ACCEPTED` → final | À activer après approbation de conformité et disponibilité des fonds |
| Règlement bancaire marchand | On-demand ou programmé vers le compte déclaré de Cotisation+ | À configurer avec pawaPay |

## Architecture recommandée

La première version opérationnelle doit définir une devise de référence par collecte. Le contributeur paie dans une devise locale compatible; Cotisation+ affiche avant confirmation le montant local, les frais applicables, la devise de référence, le taux et l’horodatage du devis. Le montant net est inscrit dans un grand livre, sans modifier rétroactivement les contributions déjà confirmées.

Les fonds ne doivent être payés à l’organisateur qu’après validation de son profil de règlement, contrôle des contributions finalisées, expiration de la période de sécurité définie, et disponibilité du portefeuille pawaPay correspondant. Chaque payout doit avoir un identifiant unique, un statut asynchrone et une preuve de transaction fournisseur. Pour les conversions transfrontalières, Cotisation+ devra conclure et documenter le processus de change et de préfinancement avec pawaPay ou un partenaire agréé avant d’activer le bouton de retrait.

## Préconditions avant un retrait réel

Il reste nécessaire de valider l’entité légale qui contracte avec pawaPay, les exigences KYC/KYB, la liste des pays et portefeuilles de payout activés, le compte bancaire de règlement marchand, les règles de frais et de change, les plafonds, la gestion fiscale ainsi que la politique de litiges. Aucun payout réel à un organisateur ne doit être déclenché tant que ces éléments ne sont pas approuvés.

## Références

[1] [pawaPay — Payouts](https://docs.pawapay.io/v2/docs/payouts)  
[2] [pawaPay — Settlement timelines](https://www.pawapay.io/settlement-timelines)  
[3] [pawaPay — FAQ settlement et transferts transfrontaliers](https://www.pawapay.io/support/ai-faq)  
[4] [pawaPay — Implementation considerations](https://docs.pawapay.io/implementation)
