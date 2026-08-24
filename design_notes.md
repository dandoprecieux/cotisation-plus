# Repères de conception

La page sera conçue comme une expérience SaaS premium et rassurante : une navigation compacte, une proposition de valeur directe, une grande zone héro contrastée et un produit mis en situation dans une interface de collecte. La direction retenue évite les codes bancaires austères et privilégie une palette chaude, une typographie éditoriale pour les titres, des fonds clairs et une hiérarchie forte.

L’expérience doit rester immédiatement compréhensible sur mobile. Le parcours principal mettra en avant trois gestes : créer une collecte, partager le lien sur WhatsApp et suivre les contributions. Les sommes seront systématiquement présentées en FCFA et les éléments de transparence — objectif, progression, derniers versements et export — seront visibles sans vocabulaire technique.

La vérification desktop confirme une landing longue, hiérarchisée et cohérente avec la palette retenue. Les sections de cas d’usage, de transparence et de tarification ont conservé une lecture nette. La vérification mobile confirme quant à elle une hiérarchie lisible sur petit écran : le menu compact ne surcharge pas l’en-tête, le titre reste dominant, l’appel à l’action est immédiatement accessible et l’aperçu de suivi suit naturellement dans le flux vertical.

Les états complémentaires ont été vérifiés : une URL de collecte inexistante fournit un message clair avec un retour vers l’accueil, tandis que l’espace organisateur affiche des indicateurs à zéro et un état vide guidant vers la création de la première collecte. Ces écrans préservent la hiérarchie visuelle et les actions importantes.

Dans une session sans authentification, la route organisateur affiche une carte dédiée avec le titre « Votre espace organisateur vous attend », une explication courte et l’action « Se connecter ». La route de collecte inexistante montre « Cette collecte est introuvable » et oriente immédiatement vers l’accueil. Les deux états rendent les limites du parcours explicites sans impasse de navigation.

La vérification de navigation confirme les textes de ces deux routes : `/dashboard` présente « Votre espace organisateur vous attend » avec le bouton « Se connecter », tandis que `/c/collecte-introuvable` présente « Cette collecte est introuvable », précise que le lien peut être incomplet ou que la page n’est plus disponible, puis propose « Découvrir Cotisation+ ».
