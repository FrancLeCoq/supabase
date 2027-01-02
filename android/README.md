# Le Coq Français, l'appli Android

Les 17 jeux installés sur le téléphone, l'actu du poulailler et Mon $FRANC. Application : `io.github.franclecoq.app`, Android 8 ou plus récent.

- `app/src/main/assets/www/` : les écrans (accueil, actu, podcasts, jeux, $FRANC) et les réglages du réveil, en HTML.
- `app/src/main/java/…/` : la partie Android. `JeuxLocaux` sert les pages depuis l'appli, `Passerelle` est la seule porte entre les pages et le téléphone, `Parties` garde la copie de secours, `Portefeuille` demande l'adresse publique au wallet Solana.
- Le réveil : `Reveils` garde les heures et les confie à Android (il sonne aussi après un redémarrage, avant même le premier déverrouillage), `Point` charge le dernier podcast d'actu, `Sonnerie` le joue puis enchaîne sur la sonnerie, `ReveilEcran` s'affiche sur l'écran verrouillé, `MaSonnerie` copie la sonnerie choisie. Si l'actu ne se charge pas en 18 secondes : la sonnerie choisie, à défaut le cocorico, à défaut l'alarme du téléphone.
- `outils/sonneries.py` fabrique les trois sonneries de la maison (`outils/cocorico.mp3` : la voix de Francis, voix IA).
- `outils/jeux.py` copie et allège les 17 jeux depuis leurs dépôts (clonés à côté de celui-ci) ; `outils/donnees.mjs` reprend leurs fiches du site.
- `essais/` : `jeux.cjs` (les 17 jeux sans réseau), `wallets.cjs`, `parcours.cjs` ; côté Android, `gradle testDebugUnitTest`.

Fabriquer : `python3 outils/jeux.py`, puis `gradle assembleRelease` avec `APPLI_CLE` (fichier de la clé) et `APPLI_MDP`. La clé de signature n'est jamais dans ce dépôt.

Droits d'auteur : © Francis Le Coq, tous droits réservés. Polices sous licence OFL, TON Connect et Mobile Wallet Adapter sous licence Apache 2.0.
