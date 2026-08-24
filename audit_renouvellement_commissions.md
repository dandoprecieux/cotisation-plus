# Audit du renouvellement Association et des commissions

**Date de l’audit :** 14 août 2026  
**Périmètre :** offre Gratuit, offre Association, dépôts Mobile Money pawaPay, commissions, reporting administratif et parcours organisateur.

## Conclusion

Le renouvellement Association et les commissions sont désormais cohérents avec les règles commerciales de Cotisation+. L’offre **Gratuit** applique **3 %** au moment de chaque contribution. L’offre **Association** applique **0 %** tant qu’elle est active, y compris pour une collecte qui existait avant l’activation de l’offre. Le taux est désormais conservé dans le paiement puis dans la contribution confirmée : les analyses administratives ne peuvent pas être modifiées rétroactivement par un changement de plan ultérieur.

## Comportement de « Prolonger d’un mois »

Le clic ne prolonge pas l’accès immédiatement. Il ouvre un nouveau formulaire Mobile Money pawaPay pour une autorisation de **5 000 FCFA**. Après l’accord de l’organisateur sur son téléphone et la confirmation `COMPLETED` par pawaPay, l’échéance est prolongée d’un mois à partir de la fin de la période active existante. Les jours déjà payés ne sont donc pas perdus. Un paiement refusé ou laissé en attente ne modifie pas l’échéance et ne retire pas l’accès déjà actif.

| Situation | Accès Association | Commission des nouvelles contributions | Action visible |
|---|---:|---:|---|
| Offre Gratuit | Non actif | 3 % | Proposition de passer à Association |
| Association active | Actif jusqu’à l’échéance | 0 % | Bouton « Prolonger d’un mois » |
| Renouvellement en attente | Accès existant conservé | 0 % jusqu’à l’échéance existante | Vérification du paiement pawaPay |
| Renouvellement refusé | Accès existant conservé | 0 % jusqu’à l’échéance existante | Motif affiché et action « Réessayer » |
| Renouvellement confirmé | Prolongé d’un mois | 0 % | Nouvelle date d’échéance affichée |

## Correctifs appliqués pendant l’audit

Le bouton « Prolonger d’un mois » restait auparavant sur la carte d’offre active, car l’état actif du compte empêchait de réafficher le formulaire. Il ouvre maintenant explicitement un nouveau cycle de règlement Mobile Money. Le statut d’une offre active est aussi conservé lorsqu’un renouvellement plus récent est encore en attente : l’interface et le tableau de bord s’appuient sur l’abonnement actif réel, et non uniquement sur le dernier enregistrement créé.

Le taux de commission est maintenant capturé dans `pawaPayments` à l’initiation, transféré vers `contributions` uniquement après la confirmation du paiement, puis utilisé par les revenus administratifs. La migration a repris les taux des collectes existantes dans les données historiques.

## Contrôles effectués

| Contrôle | Résultat |
|---|---|
| Tests automatisés | 58 tests réussis sur 15 fichiers |
| Compilation TypeScript | Réussie |
| Build de production | Réussi |
| Dépôt Association sandbox 5 000 FCFA réussi | `COMPLETED` confirmé |
| Dépôt Association sandbox 5 000 FCFA refusé | `FAILED` et `PAYMENT_NOT_APPROVED` confirmés |
| Intégrité des données | Aucun taux invalide, aucune contribution créée à partir d’un paiement refusé, aucun paiement confirmé sans contribution, aucun abonnement actif sans échéance |
| Rendu Association | Contrôlé sur desktop et mobile, avec état actif et bouton de prolongation visibles |

## Points restant avant publication publique

Les coordonnées réelles de l’éditeur, de l’hébergement et du contact doivent encore être ajoutées aux pages légales. La validation pawaPay a été effectuée en sandbox : le passage en production exige le jeton et les identifiants de prestataires pawaPay de production, puis un test de réception de callback dans l’environnement publié.

Le build signale également qu’un fichier JavaScript compressé dépasse 500 kB. Ce n’est pas un blocage fonctionnel, mais un découpage dynamique des pages secondaires améliorerait le chargement initial avant une montée en charge.
