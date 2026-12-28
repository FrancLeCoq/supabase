// ================================================================
//  rules-fr.ts — regles des jeux en francais (version anglaise : GAMES dans menus.ts).
//  Memes cles que GAMES. Les modes et niveaux portent le nom affiche dans chaque jeu.
//  A corriger en meme temps que la version anglaise.
// ================================================================
const WALLET_LINE = `<i>Pas encore de $FRANC ? Connecte ton wallet et procure-t'en !</i>`

// play : bouton de lancement ; rules : texte complet.
export const RULES_FR: Record<string, { play: string; rules: string }> = {
  tamagotchi: {
    play: '🎮 Jouer au Tamagotchi',
    rules:
      `🐓 <b>TAMAGOTCHI — Francis Le Coq</b>\n\n` +
      `Élève Francis, un coq bien français avec son béret bleu et sa pièce d'1 franc. Nourris-le, joue avec lui, garde-le en bonne santé et regarde-le évoluer !\n\n` +
      `📋 <b>Règles :</b>\n` +
      `🐣 <b>5 stades d'évolution</b> — Poussin → Petit Coq → Coq Ado → Coq Adulte → Coq Vieux\n` +
      `💛 <b>7 jauges</b> à équilibrer : Faim, Bonheur, Énergie, Santé, Hygiène, Amour, Jeu\n` +
      `🍗 Nourris-le, joue, fais-le dormir, câline-le, soigne-le, lave-le…\n` +
      `🦊 Survis aux imprévus : attaque de renards, tempête, Covid-19, visite de Chantal…\n` +
      `🏚️ Améliore ta ferme : Poulailler → Château → SpaceX 🚀\n` +
      `🌙 Jour et nuit, météo, mini-jeux et quêtes du jour\n\n` +
      `💎 <b>Essai ou détenteur de $FRANC :</b>\n` +
      `⏱️ <b>Gratuit</b> — Joue jusqu'à la fin du stade Poussin\n` +
      `♾️ <b>Détenteurs de $FRANC</b> — Les 5 stades débloqués + des surprises exclusives !\n\n` +
      WALLET_LINE,
  },
  francrun: {
    play: '🎮 Jouer à FrancRun',
    rules:
      `🐓 <b>FRANC RUN</b>\n\n` +
      `Ramasse les œufs dorés et esquive les ennemis à travers 11 niveaux !\n\n` +
      `📋 <b>Règles :</b>\n` +
      `🥚 30 œufs = +1 niveau\n` +
      `🔫 Les armes arrivent au niveau 4\n` +
      `💀 Niveau 11 = Mort subite — bats-toi jusqu'au bout !\n\n` +
      `💎 <b>Bonus des détenteurs de $FRANC :</b>\n` +
      `❤️ 10 vies au départ (au lieu d'1)\n` +
      `🔫 Triple tir — vise tout seul plusieurs ennemis\n\n` +
      WALLET_LINE,
  },
  ormuz: {
    play: '⛵ Jouer à Ormuz',
    rules:
      `⛵ <b>ORMUZ</b>\n\n` +
      `Réussiras-tu à traverser le <b>détroit d'Ormuz</b> ? 🌊\n` +
      `Sauve les poussins, survis au fleuve et coule les boss, le tout en 3D !\n\n` +
      `📋 <b>Règles :</b>\n` +
      `🐥 Ramasse les poussins — 1 à 4 points chacun, ils suivent ton bateau en convoi\n` +
      `🔫 Ton bateau tire tout seul — pilote, esquive et sers-toi du turbo\n` +
      `🐓 Remplis la jauge Cocorico pour nettoyer le fleuve d'une onde de choc\n` +
      `📦 Les caisses cachent un bouclier, un multi-tir, un aimant ou un ralenti\n` +
      `🗺️ <b>20 niveaux dans 10 mondes</b> — un boss tous les deux niveaux dès le niveau 4\n` +
      `🦊 Baron Goupil vole des poussins à ton convoi : coule-le pour les récupérer\n` +
      `💀 Après le niveau 20 : <b>Mort subite</b> — bats-toi jusqu'au bout !\n\n` +
      `💎 <b>Bonus des détenteurs de $FRANC :</b>\n` +
      `❤️ 10 vies au départ (au lieu d'1)\n` +
      `💖 +1 vie tous les 250 points (10 vies au maximum)\n\n` +
      WALLET_LINE,
  },
  eggclicker: {
    play: '🥚 Jouer à EggClicker',
    rules:
      `🥚 <b>EGG CLICKER</b>\n\n` +
      `Produis tes œufs, achète des bâtiments et bâtis une ferme grande comme un empire ! 🏰\n\n` +
      `📋 <b>Règles :</b>\n` +
      `🖱️ Tape sur Francis pour ramasser des œufs à la main\n` +
      `🏚️ Achète <b>10 producteurs</b> — du Poussin curieux au Paradoxe du coq — pour produire des œufs tout seul\n` +
      `⚡ Débloque <b>17 améliorations</b> pour multiplier ta production\n` +
      `🏆 Gagne <b>15 trophées</b> — chacun donne +1 % de bonus global\n` +
      `🪶 <b>Prestige</b> à 1 milliard d'œufs pour gagner des Plumes d'Or (+2 % permanent chacune)\n` +
      `🌧️ Jour et nuit, météo… et gare aux renards : ils mangent la moitié de tes œufs, sauf si tu appelles le chasseur (10 000 🥚) !\n` +
      `💾 Ta ferme est sauvegardée sur ton appareil et continue de produire en ton absence\n\n` +
      `💎 <b>Essai ou détenteur de $FRANC :</b>\n` +
      `⏱️ <b>Essai gratuit</b> — 10 minutes de jeu\n` +
      `♾️ <b>Détenteurs de $FRANC</b> — temps illimité !\n\n` +
      WALLET_LINE,
  },
  sudoku: {
    play: '🧩 Jouer au Sudoku',
    rules:
      `🧩 <b>SUDOKU — Le Coq Francis</b>\n\n` +
      `Résous des grilles, grimpe au classement et gagne des $FRANC virtuels avec Francis le coq ! 🐓\n\n` +
      `📋 <b>Règles :</b>\n` +
      `🔢 Remplis la grille 9×9 — chaque ligne, colonne et carré de 3×3 contient les chiffres de 1 à 9\n` +
      `🎯 <b>5 difficultés</b> : Très Facile → Très Dur\n` +
      `🎮 <b>Grille unique</b> — remplis la grille, valide, gagne ou perds\n` +
      `🏆 <b>Compétition</b> — gravis les échelons avec 3 vies et gagne des $FRANC virtuels\n` +
      `💡 Indices et aides disponibles (payants en $FRANC virtuels en Compétition)\n\n` +
      `💎 <b>Essai ou détenteur de $FRANC :</b>\n` +
      `⏱️ <b>Gratuit</b> — Grille unique, en Très Facile et Facile\n` +
      `♾️ <b>Détenteurs de $FRANC</b> — Les 5 difficultés + le mode Compétition et ses $FRANC virtuels\n\n` +
      WALLET_LINE,
  },
  mastermind: {
    play: '🎯 Jouer au Mastermind',
    rules:
      `🎯 <b>MASTERMIND — Le Coq Francis</b>\n\n` +
      `Perce le code couleur secret de Francis avant d'épuiser tes essais ! 🐓\n\n` +
      `📋 <b>Règles :</b>\n` +
      `🟢 <b>Vert</b> — bonne couleur, bien placée\n` +
      `🟠 <b>Orange</b> — bonne couleur, mal placée\n` +
      `🎯 <b>4 difficultés</b> — de 4 cases et 6 couleurs à 5 cases et 8 couleurs\n` +
      `🎮 <b>Jeu libre</b> — choisis ta difficulté, sans pression\n` +
      `🏆 <b>Compétition</b> — enchaîne les niveaux avec 3 vies, gagne des $FRANC virtuels et vise le TOP 3\n` +
      `💡 2 indices par code en Compétition (payants en $FRANC virtuels)\n\n` +
      `💎 <b>Essai ou détenteur de $FRANC :</b>\n` +
      `⏱️ <b>Gratuit</b> — Jeu libre, les 2 premières difficultés\n` +
      `♾️ <b>Détenteurs de $FRANC</b> — Les 4 difficultés + le mode Compétition et ses $FRANC virtuels\n\n` +
      WALLET_LINE,
  },
  motus: {
    play: '🟢 Jouer à Motus',
    rules:
      `🟢 <b>MOTUS — Le Coq Francis</b>\n\n` +
      `Devine le mot que Francis te cache, lettre par lettre ! 🐓\n\n` +
      `📋 <b>Règles :</b>\n` +
      `🟢 <b>Vert</b> — bonne lettre, bien placée\n` +
      `🟠 <b>Orange</b> — bonne lettre, mal placée\n` +
      `🎯 <b>3 difficultés</b> : Facile (4 lettres), Moyen (5), Dur (6)\n` +
      `🎮 <b>Grille libre</b> — entraîne-toi à ton rythme\n` +
      `🏆 <b>Compétition</b> — enchaîne les mots avec 3 vies, gagne des $FRANC virtuels et vise le TOP 3\n` +
      `🔤 La première lettre est donnée, et tu as 6 essais\n\n` +
      `💎 <b>Essai ou détenteur de $FRANC :</b>\n` +
      `⏱️ <b>Gratuit</b> — Mode Facile (4 lettres), sans limite\n` +
      `♾️ <b>Détenteurs de $FRANC</b> — Moyen et Dur + le mode Compétition et ses $FRANC virtuels\n\n` +
      WALLET_LINE,
  },
  wordsearch: {
    play: '🔍 Jouer aux Mots mêlés',
    rules:
      `🔍 <b>MOTS MÊLÉS — Le Coq Francis</b>\n\n` +
      `Repère. Entoure. Score. — retrouve tous les mots que Francis a cachés dans la grille ! 🐓\n\n` +
      `📋 <b>Règles :</b>\n` +
      `🔤 Glisse le doigt sur les mots cachés — à l'horizontale, à la verticale, en diagonale et à l'envers\n` +
      `🎯 <b>5 difficultés</b> : Très Facile → Très Dur (grilles plus grandes, plus de mots, tracés plus tordus)\n` +
      `🎮 <b>Grille unique</b> — choisis une difficulté et termine la grille\n` +
      `🏆 <b>Compétition</b> — enchaîne les grilles avec 3 vies, gagne des $FRANC virtuels et vise le TOP 3\n` +
      `💡 Indices et première lettre révélée (payants en $FRANC virtuels en Compétition)\n\n` +
      `💎 <b>Essai ou détenteur de $FRANC :</b>\n` +
      `⏱️ <b>Gratuit</b> — Grilles Très Facile et Facile\n` +
      `♾️ <b>Détenteurs de $FRANC</b> — Moyen, Dur et Très Dur + le mode Compétition et ses $FRANC virtuels\n\n` +
      WALLET_LINE,
  },
  chickensolitaire: {
    play: '🃏 Jouer à Chicken Solitaire',
    rules:
      `🃏 <b>CHICKEN SOLITAIRE — Le Coq Francis</b>\n\n` +
      `Le solitaire Klondike dans l'univers de Francis — retourne, empile et complète les quatre fondations ! 🐓\n\n` +
      `📋 <b>Règles :</b>\n` +
      `♠️ Monte les <b>4 fondations</b> par couleur, de l'As au Roi\n` +
      `🎨 Dans le tableau, empile <b>en descendant et en alternant rouge et noir</b> — seuls les Rois vont sur une colonne vide\n` +
      `👆 <b>Tape</b> une carte pour la choisir, puis l'endroit où la poser — <b>double tape</b> pour l'envoyer sur une fondation\n` +
      `🔄 Tape la pioche pour tirer ou la recommencer\n` +
      `🎆 Les quatre fondations complètes → écran de victoire avec Francis !\n\n` +
      `💎 <b>Essai ou détenteur de $FRANC :</b>\n` +
      `⏱️ <b>Gratuit</b> — Mode 1 carte\n` +
      `♾️ <b>Détenteurs de $FRANC</b> — Mode 3 cartes + 3 indices par partie + meilleur score et meilleur temps\n\n` +
      WALLET_LINE,
  },
  chickensnake: {
    play: '🐍 Jouer à Chicken Snake',
    rules:
      `🐍 <b>CHICKEN SNAKE — Le Coq Francis</b>\n\n` +
      `Rampe. Gobe. Grandis. — guide le serpent dans la ferme ! 🐓\n\n` +
      `📋 <b>Règles :</b>\n` +
      `👆 Glisse le doigt pour tourner, gobe les œufs et grandis — 1 à 10 points chacun\n` +
      `💥 Ne te mords pas la queue, et attention aux murs et aux obstacles\n` +
      `⚡ Des bonus à bien utiliser : Lent, Bouclier, Turbo, ×2 et casse-obstacle\n` +
      `🗺️ <b>12 niveaux dans 5 mondes</b> — murs, labyrinthes, bombes, tornades et un mode Infini\n\n` +
      `💎 <b>Essai ou détenteur de $FRANC :</b>\n` +
      `⏱️ <b>Gratuit</b> — Niveau 1\n` +
      `♾️ <b>Détenteurs de $FRANC</b> — Niveaux 2 à 12\n\n` +
      WALLET_LINE,
  },
  chickenfight: {
    play: '🥊 Jouer à Chicken Fight',
    rules:
      `🥊 <b>CHICKEN FIGHT — Le Coq Francis</b>\n\n` +
      `Frappe. Esquive. Assomme. — entre dans l'arène de Francis ! 🐓\n\n` +
      `📋 <b>Règles :</b>\n` +
      `🕹️ Combats en temps réel : ◀ ▶ pour bouger, ▲ pour sauter, ▼ pour s'accroupir, recule pour te mettre en garde\n` +
      `🥊 Frappe avec le bec ou le poing, l'aile et la patte — 2 manches gagnées et le combat est à toi\n` +
      `🥚 Remplis la jauge SUPER pour lâcher l'œuf mortel\n` +
      `📱 Plus confortable avec le téléphone à l'horizontale\n` +
      `📊 <b>Mon coq</b> — XP, plumes, statistiques et trophées\n\n` +
      `🎮 <b>Modes :</b>\n` +
      `🥊 <b>Entraînement</b> — Kung Fu Man, 3 intensités\n` +
      `🏆 <b>Combat</b> — une campagne de 11 combattants, à débloquer avec l'XP\n` +
      `🐓 <b>Combat de Coq</b> — les vrais coqs : Coq Fu Man, le Valet, la Reine et le Roi\n` +
      `🌃 <b>La Street</b> — traverse la ville sombre, ramasse des armes et survis\n` +
      `⚔️ <b>Duel en ligne</b> — bientôt disponible\n\n` +
      `💎 <b>Essai ou détenteur de $FRANC :</b>\n` +
      `⏱️ <b>Gratuit</b> — L'entraînement, le premier combattant de chaque mode et La Street avec 1 vie\n` +
      `♾️ <b>Détenteurs de $FRANC</b> — Tous les combattants à débloquer et 4 vies dans La Street\n\n` +
      WALLET_LINE,
  },
  chickenreflex: {
    play: '⚡ Jouer à Chicken Reflex',
    rules:
      `⚡ <b>CHICKEN REFLEX — Le Coq Francis</b>\n\n` +
      `Tape vite. Bats le chrono. — 30 secondes de réflexes ! 🐓\n\n` +
      `📋 <b>Règles :</b>\n` +
      `👆 Une cible apparaît — tape-la le plus vite possible… mais JAMAIS le renard 🦊 !\n` +
      `🥚 <b>Points :</b> butin de la ferme (œuf, maïs, ver, pièce) +1 · Francis +2 · Valet +3 · Reine +4 · Roi +5\n` +
      `⚠️ <b>Pénalités :</b> renard ou œuf piégé −2 · tape dans le vide −1 · tape en moins de 90 ms −1\n` +
      `⏱️ Le rythme accélère pendant les 30 s — dans les 6 dernières secondes, deux fois plus de renards !\n\n` +
      `🎮 <b>Difficulté :</b>\n` +
      `🟢 <b>Facile</b> — pour tous\n` +
      `🟠 <b>Moyen</b> — pour tous (plus rapide, plus de renards)\n` +
      `🔴 <b>Difficile</b> — détenteurs de $FRANC (le plus rapide + des pièges)\n\n` +
      `🏆 <b>Classement général</b> — un par niveau, le meilleur score gagne (à égalité, la réaction la plus rapide l'emporte).\n\n` +
      `💎 <b>Essai ou détenteur de $FRANC :</b>\n` +
      `⏱️ <b>Gratuit</b> — Facile et Moyen\n` +
      `♾️ <b>Détenteurs de $FRANC</b> — Difficile (avec ton wallet ou des ⭐ Stars)\n\n` +
      WALLET_LINE,
  },
  chickenmemory: {
    play: '🧠 Jouer à Chicken Memory',
    rules:
      `🧠 <b>CHICKEN MEMORY — Le Coq Francis</b>\n\n` +
      `Retourne. Associe. Mémorise. — retrouve toutes les paires du poulailler de Francis ! 🐓\n\n` +
      `📋 <b>Règles :</b>\n` +
      `👆 Tape une carte pour la retourner, puis une deuxième — une paire reste visible, sinon les cartes se cachent à nouveau\n` +
      `🏆 <b>Score :</b> +100 par paire, combo jusqu'à ×5 (+20 à chaque fois), −8 par erreur + bonus de vitesse et de sans-faute\n` +
      `💡 3 indices par partie (une paire montrée) — détenteurs de $FRANC ou ⭐ seulement\n` +
      `🎯 Chaque mode garde son meilleur score et son meilleur temps\n\n` +
      `📊 <b>Difficulté :</b>\n` +
      `🟢 Facile 6 paires · 🟡 Normal 10 paires — pour tous\n` +
      `🔴 Expert 15 paires — détenteurs de $FRANC ou ⭐\n\n` +
      `💎 <b>Essai ou détenteur de $FRANC :</b>\n` +
      `⏱️ <b>Gratuit</b> — Facile et Normal\n` +
      `♾️ <b>Détenteurs de $FRANC</b> — Expert + 3 indices par partie\n\n` +
      WALLET_LINE,
  },
  eggsponential: {
    play: '📈 Jouer à Eggsponential',
    rules:
      `📈 <b>EGGSPONENTIAL — Le Coq Francis</b>\n\n` +
      `Glisse. Fusionne. Grandis. — un 2048 avec des œufs, à la poursuite du plus gros ! 🐓\n\n` +
      `📋 <b>Règles :</b>\n` +
      `👆 Glisse ⬆️⬇️⬅️➡️ — tous les œufs se déplacent, et deux œufs identiques fusionnent pour passer au rang suivant\n` +
      `🥚 Un nouvel œuf apparaît après chaque coup — c'est fini quand la grille 4×4 est bloquée\n` +
      `🏆 Chaque fusion rapporte des points ; plusieurs fusions en un seul coup donnent un bonus multiplicateur\n` +
      `🎯 11 espèces à faire éclore, jusqu'au <b>Francis doré</b>\n\n` +
      `💎 <b>Essai ou détenteur de $FRANC :</b>\n` +
      `⏱️ <b>Gratuit</b> — Mode Classique\n` +
      `♾️ <b>Détenteurs de $FRANC</b> — Mode Doré : score ×2, 3 retours en arrière et le classement mondial\n\n` +
      WALLET_LINE,
  },
  chickenmine: {
    play: '💣 Jouer à Chicken Mine',
    rules:
      `💣 <b>CHICKEN MINE — Le Coq Francis</b>\n\n` +
      `Ouvre. Marque. Ne réveille pas les renards ! — le démineur de Francis 🦊🐓\n\n` +
      `📋 <b>Règles :</b>\n` +
      `👆 Tape une case pour l'ouvrir — le chiffre indique combien de renards 🦊 se cachent autour\n` +
      `🚩 Appuie longuement (ou passe en Mode drapeau) pour marquer un renard ; tape un chiffre dont tous les renards sont marqués pour ouvrir le reste\n` +
      `✅ La première case est toujours sûre — marque tous les renards et ouvre toutes les cases sûres pour gagner\n` +
      `🏆 <b>Score :</b> renards × 20 + bonus de vitesse (jusqu'à ×2 en moins de 8 s environ par renard)\n` +
      `⭐ Des bonus se débloquent avec ton score total : Flair (300), Balise (700), Bouclier (1200) — une fois par partie\n\n` +
      `📊 <b>Difficulté :</b>\n` +
      `🗺️ 12 niveaux dans 5 mondes — de 8×8 (8 renards) à 12×16 (46 renards)\n\n` +
      `💎 <b>Essai ou détenteur de $FRANC :</b>\n` +
      `⏱️ <b>Gratuit</b> — Niveaux 1 à 6\n` +
      `♾️ <b>Détenteurs de $FRANC</b> — Niveaux 7 à 12\n\n` +
      WALLET_LINE,
  },
  chickenblast: {
    play: '💥 Jouer à Chicken Blast',
    rules:
      `💥 <b>CHICKEN BLAST — Le Coq Francis</b>\n\n` +
      `Glisse. Remplis. Explose. — un puzzle de blocs tranquille, sans chrono ni rotation ! 🐓\n\n` +
      `📋 <b>Règles :</b>\n` +
      `🧩 <b>Glisse</b> les blocs sur la grille — une ligne ou une colonne pleine disparaît\n` +
      `🚫 Pas de rotation, pas de chrono — c'est fini quand plus aucune pièce ne rentre\n` +
      `🏆 <b>Score :</b> 1 pt par case posée + les lignes effacées (10 × lignes² × combo, combo jusqu'à ×5)\n` +
      `✨ Efface des lignes <b>et</b> des colonnes en même temps pour les plus gros gains\n\n` +
      `🎮 <b>Modes :</b>\n` +
      `🎯 <b>Jeu libre</b> — choisis un niveau et vise ton meilleur score\n` +
      `🗺️ <b>Aventure</b> (détenteurs) — niveaux enchaînés, 3 vies, objectifs de lignes, $FRANC virtuels et TOP 3\n\n` +
      `📊 <b>Difficulté :</b>\n` +
      `🟢 Facile 8×8 · 🟡 Normal 8×8 (Tétrominos) — pour tous\n` +
      `🟠 Difficile 8×8 · 🔴 Expert 9×9 — détenteurs de $FRANC\n\n` +
      `💎 <b>Essai ou détenteur de $FRANC :</b>\n` +
      `⏱️ <b>Gratuit</b> — Facile et Normal\n` +
      `♾️ <b>Détenteurs de $FRANC</b> — Difficile, Expert + le mode Aventure et ses $FRANC virtuels\n\n` +
      WALLET_LINE,
  },
  chickenhang: {
    play: '🪝 Jouer à Chicken Hang',
    rules:
      `🪝 <b>CHICKEN HANG — Le Coq Francis</b>\n\n` +
      `Devine le mot avant que Francis ne perde toutes ses plumes ! 🐓\n\n` +
      `📋 <b>Règles :</b>\n` +
      `🔤 Choisis des lettres pour découvrir le mot caché, une à la fois\n` +
      `🪶 Chaque mauvaise lettre coûte une plume à Francis — trouve le mot avant qu'il ne les perde toutes\n` +
      `🎯 <b>5 difficultés</b> — des mots de 4 à 8 lettres\n` +
      `🎮 <b>Mot libre</b> — un mot à la fois, à ton rythme\n` +
      `🏆 <b>Compétition</b> — enchaîne les mots avec 3 vies, gagne des $FRANC virtuels et vise le TOP 3\n` +
      `💡 Indices et plumes de secours en Compétition (payants en $FRANC virtuels)\n\n` +
      `💎 <b>Essai ou détenteur de $FRANC :</b>\n` +
      `⏱️ <b>Gratuit</b> — Mots de 4 et 5 lettres\n` +
      `♾️ <b>Détenteurs de $FRANC</b> — Mots de 6 à 8 lettres + le mode Compétition et ses $FRANC virtuels\n\n` +
      WALLET_LINE,
  },
}

export const RULES_MENU_FR =
  `🎉 <b>Bienvenue dans l'univers des jeux de Francis</b>\n\n` +
  `🐓 <b>Tamagotchi</b> — Garde Francis en vie\n` +
  `🔫 <b>FrancRun</b> — Cours. Esquive. Score.\n` +
  `⛵ <b>Ormuz</b> — Survis à la traversée\n` +
  `🥚 <b>EggClicker</b> — Bâtis ton empire\n` +
  `🧩 <b>Sudoku</b> — Résous. Rivalise. Gagne.\n` +
  `🎯 <b>Mastermind</b> — Casse le code\n` +
  `🟢 <b>Motus</b> — Devine le mot caché\n` +
  `🔍 <b>Words searches</b> — Repère. Entoure. Score.\n` +
  `🃏 <b>Chicken Solitaire</b> — Retourne. Empile. Gagne.\n` +
  `🐍 <b>Chicken Snake</b> — Rampe. Gobe. Grandis.\n` +
  `🥊 <b>Chicken Fight</b> — Frappe. Esquive. Assomme.\n` +
  `⚡ <b>Chicken Reflex</b> — Tape vite. Bats le chrono.\n` +
  `🧠 <b>Chicken Memory</b> — Retourne. Associe. Mémorise.\n` +
  `📈 <b>Eggsponential</b> — Glisse. Fusionne. Grandis.\n` +
  `💣 <b>Chicken Mine</b> — Ouvre. Marque. Évite les renards.\n` +
  `💥 <b>Chicken Blast</b> — Glisse. Remplis. Explose.\n` +
  `🪝 <b>Chicken Hang</b> — Devine le mot.\n\n` +
  `<i>Touche un jeu pour lire ses règles, puis joue ! 🐓</i>`
