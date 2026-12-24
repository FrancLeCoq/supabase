// ════════════════════════════════════════════════════════════════════════
//  notify-pets — Notifications Francis le Coq (bot Telegram)
//  Règles : alerte vitale à chaque cycle (2h) sans anti-spam ;
//           message positif si tout va bien et rien envoyé depuis 6h.
//  Securite : header x-cron-secret == CRON_SECRET.
//  Messages BILINGUES FR/EN. Banque : 50 bonheurs + 20 par cas de mort.
// ════════════════════════════════════════════════════════════════════════
import { createClient } from 'jsr:@supabase/supabase-js@2'

// ── Taux de déplétion par heure réelle (doivent matcher engine.js) ──
const RATES = { faim: 5, sante: 2.8846, energie: 4.1667, hygiene: 3.8462, amour: 2.6786, jeu: 3.3333 }
const STAGE_MULT = [1.6, 1.512, 1.296, 1.08, 1.6] // poussin, petit, ado, adulte, vieux

const SEUIL_DIRECT = 25        // Faim / Santé / Énergie (mort directe à 0%)
const SEUIL_PAIRE  = 15        // Jeu / Amour / Hygiène (mort par paire sous 10%)
const POSITIVE_AFTER_HOURS = 6 // message positif si rien envoyé depuis 6h

const cl = (v: number) => Math.max(0, Math.min(100, v))

// ════════════════════════════════════════════════════════════════════════
//  BANQUE DE MESSAGES — FRANÇAIS
// ════════════════════════════════════════════════════════════════════════
const FR = {
  // ─── 50 messages de BONHEUR (Francis heureux, gratitude, boutades basse-cour) ───
  happy: [
    "🥰 Francis pète la forme grâce à toi ! Le plus heureux des coqs.",
    "🐔 Cocorico de bonheur ! Francis t'adore, tu prends super soin de lui 💛",
    "🌟 Francis se pavane fièrement... il a le meilleur éleveur du monde !",
    "😊 Tout roule pour Francis ! Merci de si bien t'occuper de lui.",
    "🏅 Bravo l'éleveur ! Francis est en pleine santé et déborde de joie.",
    "💛 Francis t'envoie un petit cocorico d'amour. Continue comme ça !",
    "🐓 Francis bombe le torse : aucune poule de la basse-cour n'est aussi choyée que lui !",
    "✨ Francis chantonne au soleil. La vie de coq est belle avec toi.",
    "🌽 Le ventre plein, le moral au top : Francis te tire son chapeau (à plumes).",
    "😎 Francis fait le malin devant les poules : « Regardez mon éleveur de luxe ! »",
    "🎉 Francis danse la gigue du coq comblé. Tu gères !",
    "💪 Francis se sent invincible aujourd'hui. Merci chef !",
    "🥚 Francis murmure aux poules que tu es le meilleur. Elles sont jalouses.",
    "🌈 Journée parfaite pour Francis : ni faim, ni cafard, juste du bonheur.",
    "🐔 « Coâ-coâ-magnifique ! » s'exclame Francis en te voyant arriver.",
    "❤️ Francis a le cœur gros... de tendresse pour toi. Quel duo !",
    "🏆 Francis remporte le concours du coq le plus heureux. Toi aussi, en fait.",
    "🌻 Francis picore tranquillement, l'âme en paix. Merci pour tout.",
    "😄 Francis ferait bien un câlin, mais il est trop occupé à être heureux.",
    "🪶 Francis lustre ses plumes : il veut être beau pour son éleveur préféré.",
    "🐣 Même les poussins de la basse-cour envient la belle vie de Francis !",
    "🎶 Francis improvise un cocorico jazzy. Inspiration : le bonheur que tu lui donnes.",
    "🌞 Francis prend le soleil, repu et serein. La belle vie, quoi.",
    "🤩 Francis raconte partout qu'il a l'éleveur le plus génial de la ferme.",
    "💖 Francis t'a dans la plume... euh, dans le cœur. Merci !",
    "🥇 Niveau bonheur : maximum. Francis valide ton élevage à 100%.",
    "🐔 Francis fait la roue (enfin, il essaie). C'est qu'il est content !",
    "😌 Tout est calme et doux dans la basse-cour. Francis savoure.",
    "🌟 Francis brille de mille feux. Le secret ? Un éleveur en or.",
    "🍀 Francis se sent chanceux de t'avoir. Et il a bien raison.",
    "🐓 Le coq du voisin est jaloux : Francis a clairement la meilleure vie.",
    "🎁 Francis n'a besoin de rien... à part te dire merci. Cocorico !",
    "😊 Francis ronronne presque (oui, un coq qui ronronne, c'est rare).",
    "🌼 Francis cueille des compliments pour toi : tu es un éleveur en or.",
    "💛 Le bonheur de Francis déborde. Tu peux être fier de toi.",
    "🐔 Francis fait coucou de l'aile : tout va parfaitement bien !",
    "🥳 Francis organise une petite fête dans la basse-cour. Thème : « Merci l'éleveur ».",
    "😺 Francis est tellement bien qu'il en oublierait presque de chanter le matin.",
    "🌄 Lever de soleil, Francis épanoui : encore une belle journée grâce à toi.",
    "🪺 Francis a tout ce qu'il faut. Une vie de coq, la vraie.",
    "💫 Francis flotte sur un petit nuage. Direction : le bonheur total.",
    "🐓 « Je suis le roi de la basse-cour ! » clame Francis, et c'est grâce à toi.",
    "🌽 Francis a le bec heureux et le jabot plein. Que demander de plus ?",
    "❤️ Francis t'enverrait des fleurs s'il avait des mains. À défaut : cocorico !",
    "😎 Francis porte son béret avec fierté : il a l'éleveur le plus stylé.",
    "🎈 Le moral de Francis est gonflé à bloc. Merci pour ces bons soins !",
    "🐔 Francis picore le bonheur à pleines plumes. Belle vie, bel éleveur.",
    "🌟 Francis est aux anges. Les poules disent qu'il n'a jamais été aussi rayonnant.",
    "💛 Petit cocorico du soir : Francis te souhaite une douce soirée. Tout va bien !",
    "🥰 Francis dort sur ses deux pattes, l'esprit tranquille. Merci, éleveur en or.",
  ],
  adieu: [
    "🕊️ Francis est parti, paix à son âme. Il a rejoint le grand poulailler céleste.",
    "💔 Francis nous a quittés... La basse-cour porte le deuil de son plus beau coq.",
    "🪦 Repose en paix, Francis. Tu resteras à jamais le roi de la basse-cour.",
    "😢 Francis a poussé son dernier cocorico. Adieu, fidèle compagnon à plumes.",
    "🕯️ Francis s'est éteint paisiblement. Merci pour les bons moments passés ensemble.",
  ],
    faim: [
      "🌽 Francis a le bec qui claque dans le vide... Tu vas vraiment le laisser mourir de faim ?",
      "🍗 « Un grain ! Un grain ! Mon royaume pour un grain ! » hurle Francis, ventre vide.",
      "😩 Le jabot de Francis crie famine. Un petit geste avant la catastrophe ?",
      "🥖 Francis lorgne désespérément la mangeoire vide. C'est l'heure de la garnir, non ?",
      "💀 Famine imminente ! Francis fait ses adieux aux poules... à moins que tu le nourrisses ?",
      "🐔 Francis a tellement faim qu'il rêve de baguettes géantes. Réveille-le avec un vrai repas !",
      "😵 Les pattes flageolantes, Francis tient à peine debout. La faim le ronge. Vite !",
      "🌾 « Je picore de l'air depuis des heures... » se lamente Francis. Tu interviens ?",
      "⏳ Le compte à rebours de la faim est lancé. Francis compte sur toi pour l'arrêter.",
      "🍽️ Une assiette vide, un coq affamé, un éleveur absent... Quelle triste histoire. À toi de la réécrire !",
      "😢 Francis n'a plus la force de chanter. Son ventre gargouille un cocorico désespéré.",
      "🆘 Alerte famine rouge ! Francis va défaillir si tu ne le nourris pas maintenant.",
      "🐓 Même les vers de terre se moquent de Francis tellement il est affamé. L'humiliation !",
      "🥺 « Un dernier grain avant la fin ? » demande Francis avec ses yeux de poussin triste.",
      "🌽 Francis fouille la terre en vain. Pas une graine. Tu vas le sauver de la famine ?",
      "💔 Le ventre vide brise le cœur de Francis. Et le tien aussi, j'espère. Nourris-le !",
      "😨 Francis voit déjà la lumière au bout du poulailler... ou c'est juste la faim ? Vite, à table !",
      "🍞 Francis donnerait toutes ses plumes pour une miette. Tu peux faire mieux : un vrai repas !",
      "⚠️ Sans nourriture, Francis ne passera pas la journée. La balle est dans ton camp, éleveur.",
      "🐔 « Cot cot... j'ai si faim... » Le murmure de Francis s'éteint. Réagis avant qu'il soit trop tard !",
    ],
    sante: [
      "🤒 Francis tousse, éternue et grelotte. Sa santé s'effondre. Un soin, vite !",
      "💊 Le thermomètre de Francis explose ! Sans soin, c'est la fin. Tu l'aides ?",
      "🏥 Francis voit double et tient à peine debout. La maladie gagne. Interviens !",
      "😷 « Je crois que je couve quelque chose... » dit Francis, plus pâle qu'un œuf. Soigne-le !",
      "💀 La maladie ronge Francis. Veux-tu vraiment qu'il rejoigne le poulailler céleste ?",
      "🤧 Atchoum ! Francis répand ses microbes dans toute la basse-cour. Un remède s'impose !",
      "🩺 Le docteur des poules est formel : sans soin immédiat, Francis ne tiendra pas. À toi de jouer !",
      "😖 Francis se traîne, fiévreux et faible. Tu ne vas pas l'abandonner malade, si ?",
      "⚕️ Santé critique ! Le petit cœur de Francis bat de plus en plus faiblement. Soigne-le vite !",
      "🌡️ Francis bout de fièvre. Encore un peu et il sera trop tard. Un remède, éleveur !",
      "😩 « Mes plumes tombent, ma crête pâlit... » se plaint Francis. La maladie l'emporte !",
      "🆘 Urgence santé ! Francis a besoin de soins MAINTENANT, pas demain.",
      "🐔 Francis est si malade qu'il a oublié comment chanter. Rends-lui la santé !",
      "💔 Voir Francis souffrir ainsi, c'est déchirant. Un soin et il revit. Qu'attends-tu ?",
      "😵 Francis délire et parle aux épouvantails. La fièvre monte. Soigne-le d'urgence !",
      "🤒 Le rhume du coq se transforme en pneumonie de poulailler. Agis avant le drame !",
      "⏳ La santé de Francis file vers le zéro fatidique. Tu peux encore tout sauver.",
      "🩹 Un petit soin suffirait à sauver Francis. Vas-tu le laisser dépérir ?",
      "😢 Francis murmure : « Dis à la basse-cour... que je l'aimais... » NON ! Soigne-le, vite !",
      "⚠️ Sans intervention, la maladie aura raison de Francis aujourd'hui. C'est ta décision.",
    ],
    energie: [
      "😴 Francis s'écroule de fatigue, paupières lourdes. Vite, au lit avant l'épuisement !",
      "🥱 « Je n'en peux plus... » bâille Francis en titubant. Envoie-le dormir d'urgence !",
      "🔋 Batterie de Francis : 1%. Encore un effort et il s'éteint. Au dodo !",
      "💤 Francis pique du bec littéralement. L'épuisement le guette. Couche-le !",
      "💀 Mort de fatigue imminente ! Francis a besoin de sommeil ou c'est la fin.",
      "😩 Francis n'a plus la force de lever une plume. Le sommeil est vital. Maintenant !",
      "🛌 « Juste cinq minutes... » supplie Francis, à bout. Offre-lui un vrai repos !",
      "😵‍💫 La tête qui tourne, les pattes molles : Francis frôle l'épuisement total. Dodo, vite !",
      "⏳ L'énergie de Francis tombe à zéro. Sans sommeil, il ne se relèvera pas.",
      "🥱 Francis s'endort debout au milieu des poules. Mets-le au lit avant le drame !",
      "😴 Francis confond le jour et la nuit tellement il est crevé. Repos d'urgence !",
      "🆘 Épuisement critique ! Francis va s'effondrer pour de bon si tu n'agis pas.",
      "🐔 Même chanter le matin demande trop d'effort à Francis. Laisse-le dormir, vite !",
      "💔 Francis lutte pour garder les yeux ouverts. Un bon somme le sauverait. Agis !",
      "😪 « Je suis si fatigué que je rêve éveillé... » dit Francis. Couche-le avant l'épuisement !",
      "🌙 La nuit tombe et Francis tombe avec elle. Sommeil vital requis !",
      "⚠️ Sans repos immédiat, l'épuisement emportera Francis. À toi de décider.",
      "🛏️ Le lit de paille appelle Francis désespérément. Réponds à l'appel avant qu'il soit trop tard !",
      "😴 Francis ronfle déjà debout. Allonge-le avant que la fatigue ne gagne définitivement.",
      "🥱 Dernier bâillement avant le grand sommeil ? Pas si tu l'envoies dormir MAINTENANT !",
    ],
    jeu: [
      "🎮 Francis tourne en rond, l'œil vide d'ennui. Joue avec lui avant qu'il déprime !",
      "🥏 « On ne joue plus jamais ?... » soupire Francis, tristounet. Un petit jeu ?",
      "😑 L'ennui ronge Francis. Combiné à la solitude, ça devient dangereux. Distrais-le !",
      "🪁 Francis fixe le vide depuis des heures. Sauve-le de l'ennui mortel !",
      "💀 Ennui + manque d'amour = danger ! Francis a besoin de fun ET de câlins. Vite !",
      "🎲 Francis a oublié ce qu'est s'amuser. Rappelle-lui avec un bon jeu !",
      "😩 « La vie de coq est si monotone... » se lamente Francis. Anime sa journée !",
      "🃏 Francis bâille d'ennui à s'en décrocher le bec. Une partie pour le réveiller ?",
      "⚽ Même les cailloux sont plus divertissants que la routine de Francis. Change ça !",
      "😶 Francis sombre dans la morosité. Le jeu est son remède. Tu lui offres ?",
      "🎯 L'ennui guette, la déprime rôde. Francis a besoin de toi pour s'amuser !",
      "🐔 « Je m'ennuie tellement que je compte les grains de poussière... » Aide Francis !",
      "🥱 Francis trouve le temps long, très long. Une partie de jeu réveillerait sa joie !",
      "💔 Un coq qui s'ennuie est un coq triste. Et un coq triste, c'est fragile. Joue !",
      "🎈 Francis rêve d'aventures mais s'enlise dans l'ennui. Sois son partenaire de jeu !",
      "😪 La déprime pointe son bec. Distrais Francis avant qu'elle s'installe pour de bon !",
      "🎪 La basse-cour est devenue un désert d'ennui pour Francis. Ramène le fun !",
      "⏳ L'ennui mine Francis jour après jour. Un peu de jeu et il revit. Qu'attends-tu ?",
      "🐓 Francis envie les poussins qui jouent. Offre-lui sa dose de fun avant la déprime !",
      "😔 « À quoi bon... » murmure Francis, gagné par l'ennui. Prouve-lui que la vie est fun !",
    ],
    amour: [
      "💕 Francis se sent seul au monde... Un câlin avant que son petit cœur ne lâche ?",
      "😢 « Personne ne m'aime... » renifle Francis. Démens-le avec un gros câlin !",
      "💔 Le cœur de Francis se serre de solitude. Combiné à l'ennui, c'est critique. Câline-le !",
      "🥺 Francis quémande de l'affection avec ses grands yeux. Tu vas le repousser ?",
      "💀 Solitude + ennui = danger mortel ! Francis a besoin d'amour MAINTENANT.",
      "🫂 Francis n'a pas eu de câlin depuis si longtemps... Répare ça vite !",
      "😿 « Suis-je donc si peu aimable ? » se demande Francis, le moral à zéro. Rassure-le !",
      "💗 Le réservoir d'amour de Francis est vide. Remplis-le avant qu'il ne déprime !",
      "🐔 Francis regarde les couples de poules avec envie. Offre-lui un peu de tendresse !",
      "😞 La solitude pèse sur les plumes de Francis. Un câlin et tout change. Vas-y !",
      "💞 Francis a le cœur gros et personne pour le consoler... à part toi. Câline-le !",
      "🥀 Sans amour, Francis se fane comme une fleur oubliée. Arrose-le de tendresse !",
      "😔 « Un petit câlin, c'est trop demander ? » soupire Francis. Réponds à son appel !",
      "💔 Un coq mal-aimé est un coq en danger. Prouve à Francis qu'il compte pour toi !",
      "🫀 Le petit cœur de Francis bat tristement, en manque d'affection. Console-le vite !",
      "😢 Francis pleure dans son coin de poulailler. Sèche ses larmes d'un câlin !",
      "💕 « M'aimes-tu encore, dis ? » demande Francis, inquiet. Montre-lui que oui !",
      "⏳ Le manque d'amour ronge Francis jour après jour. Câline-le avant le drame !",
      "🐓 Francis a besoin de se sentir aimé pour vivre. Es-tu là pour lui ?",
      "😿 Solitude mortelle en approche... Un câlin de toi, et Francis retrouve goût à la vie !",
    ],
    hygiene: [
      "🚿 Francis baigne dans la crasse... Sa santé en pâtit déjà. Une douche, vite !",
      "🦠 Les microbes font la fête sur Francis ! Combiné à sa santé fragile, c'est risqué. Nettoie-le !",
      "🤢 « Ça sent le coq pas frais ici... » Même les mouches fuient Francis. Douche d'urgence !",
      "💀 Crasse + santé basse = septicémie imminente ! Lave Francis avant l'infection.",
      "🧼 Francis est si sale qu'on ne voit plus ses belles plumes. Un bon nettoyage s'impose !",
      "😷 La saleté ronge la santé de Francis. Le duo est mortel. Nettoie-le maintenant !",
      "🪣 Francis patauge dans sa propre crasse. Offre-lui un bain salvateur !",
      "🐔 « Je me gratte, je me gratte... » Francis est infesté. Une douche le sauverait !",
      "🦟 La basse-cour entière se bouche le nez. Francis a besoin d'un grand nettoyage, vite !",
      "⚠️ Hygiène au plus bas, santé qui suit : Francis risque l'infection. Agis !",
      "😖 Francis se sent sale et malheureux. Un brin de toilette et il revit. Vas-y !",
      "🧽 La crasse colle aux plumes de Francis comme un mauvais sort. Brise-le avec une douche !",
      "💔 Un coq crasseux est un coq en danger d'infection. Sauve Francis, lave-le !",
      "🚿 « À l'aide, je suis tout poisseux ! » crie Francis. Réponds à son appel propreté !",
      "🦠 Les bactéries grignotent la santé de Francis. La douche est son bouclier. Utilise-le !",
      "😵 Francis attrape la crève à force d'être sale. Nettoie-le avant la septicémie !",
      "🪥 Francis rêve de redevenir propre et beau. Exauce son vœu avant le drame sanitaire !",
      "⏳ La saleté mine Francis et sa santé chute avec. Un nettoyage urgent le sauverait.",
      "🐓 Francis n'ose plus se montrer aux poules tellement il est sale. Et sa santé trinque !",
      "😢 « Vais-je finir rongé par les microbes ? » s'inquiète Francis. Pas si tu le laves, vite !",
    ],
};

const EN = {
    happy: [
      "🥰 Francis is thriving thanks to you! The happiest rooster around.",
      "🐔 A joyful cock-a-doodle-doo! Francis adores you, you take great care of him 💛",
      "🌟 Francis struts proudly... he's got the best keeper in the world!",
      "😊 All good for Francis! Thanks for looking after him so well.",
      "🏅 Well done, keeper! Francis is healthy and bursting with joy.",
      "💛 Francis sends you a little love crow. Keep it up!",
      "🐓 Francis puffs his chest: no hen in the yard is as pampered as he is!",
      "✨ Francis hums in the sun. Rooster life is good with you around.",
      "🌽 Full belly, high spirits: Francis tips his (feathered) hat to you.",
      "😎 Francis shows off to the hens: « Look at my deluxe keeper! »",
      "🎉 Francis dances the happy-rooster jig. You rock!",
      "💪 Francis feels invincible today. Thanks, boss!",
      "🥚 Francis whispers to the hens that you're the best. They're jealous.",
      "🌈 Perfect day for Francis: no hunger, no blues, just happiness.",
      "🐔 « Coo-coo-magnificent! » exclaims Francis when he sees you coming.",
      "❤️ Francis's heart is full... of tenderness for you. What a duo!",
      "🏆 Francis wins the happiest-rooster contest. So do you, really.",
      "🌻 Francis pecks away peacefully, soul at ease. Thanks for everything.",
      "😄 Francis would love a cuddle, but he's too busy being happy.",
      "🪶 Francis preens his feathers: he wants to look sharp for his favorite keeper.",
      "🐣 Even the yard's chicks envy Francis's good life!",
      "🎶 Francis improvises a jazzy crow. Inspiration: the joy you give him.",
      "🌞 Francis suns himself, full and serene. The good life, indeed.",
      "🤩 Francis tells everyone he's got the greatest keeper on the farm.",
      "💖 Francis has you under his feather... er, in his heart. Thank you!",
      "🥇 Happiness level: maxed out. Francis rates your care 100%.",
      "🐔 Francis fans his tail (well, he tries). He's that happy!",
      "😌 All is calm and cozy in the yard. Francis savors it.",
      "🌟 Francis shines bright. The secret? A golden keeper.",
      "🍀 Francis feels lucky to have you. And he's absolutely right.",
      "🐓 The neighbor's rooster is jealous: Francis clearly has the best life.",
      "🎁 Francis needs nothing... except to say thanks. Cock-a-doodle-doo!",
      "😊 Francis almost purrs (yes, a purring rooster is rare).",
      "🌼 Francis gathers compliments for you: you're a golden keeper.",
      "💛 Francis's happiness overflows. You can be proud of yourself.",
      "🐔 Francis waves a wing: everything's perfectly fine!",
      "🥳 Francis throws a little party in the yard. Theme: « Thank you, keeper ».",
      "😺 Francis is so content he might forget to crow in the morning.",
      "🌄 Sunrise, Francis blooming: another beautiful day thanks to you.",
      "🪺 Francis has all he needs. A real rooster's life.",
      "💫 Francis floats on a little cloud. Destination: total bliss.",
      "🐓 « I'm the king of the yard! » crows Francis, and it's all thanks to you.",
      "🌽 Francis has a happy beak and a full crop. What more could he want?",
      "❤️ Francis would send you flowers if he had hands. Instead: a crow!",
      "😎 Francis wears his beret with pride: he's got the most stylish keeper.",
      "🎈 Francis's spirits are sky-high. Thanks for the great care!",
      "🐔 Francis pecks at happiness by the beakful. Good life, good keeper.",
      "🌟 Francis is over the moon. The hens say he's never glowed so bright.",
      "💛 Evening crow: Francis wishes you a sweet night. All is well!",
      "🥰 Francis sleeps soundly on both feet, mind at peace. Thanks, golden keeper.",
    ],
  adieu: [
    "🕊️ Francis has passed away, rest his soul. He's joined the great coop in the sky.",
    "💔 Francis has left us... The yard mourns its finest rooster.",
    "🪦 Rest in peace, Francis. You'll forever be the king of the yard.",
    "😢 Francis crowed his very last. Farewell, faithful feathered friend.",
    "🕯️ Francis passed away peacefully. Thank you for the good times together.",
  ],
    faim: [
      "🌽 Francis's beak snaps at thin air... Are you really going to let him starve?",
      "🍗 « A grain! A grain! My kingdom for a grain! » cries Francis, belly empty.",
      "😩 Francis's crop is screaming with hunger. A small gesture before disaster?",
      "🥖 Francis eyes the empty feeder desperately. Time to fill it, right?",
      "💀 Starvation imminent! Francis bids the hens farewell... unless you feed him?",
      "🐔 Francis is so hungry he dreams of giant baguettes. Wake him with a real meal!",
      "😵 Legs wobbling, Francis can barely stand. Hunger is eating him. Quick!",
      "🌾 « I've been pecking air for hours... » Francis laments. Will you step in?",
      "⏳ The hunger countdown has started. Francis counts on you to stop it.",
      "🍽️ An empty plate, a starving rooster, an absent keeper... A sad tale. Rewrite it!",
      "😢 Francis has no strength left to crow. His belly growls a desperate cock-a-doodle.",
      "🆘 Red famine alert! Francis will faint if you don't feed him now.",
      "🐓 Even the earthworms mock how hungry Francis is. The humiliation!",
      "🥺 « One last grain before the end? » Francis asks with sad little chick eyes.",
      "🌽 Francis digs the ground in vain. Not a seed. Will you save him from starving?",
      "💔 An empty belly breaks Francis's heart. And yours too, I hope. Feed him!",
      "😨 Francis already sees the light at the end of the coop... or is it just hunger? Quick, dinner!",
      "🍞 Francis would give all his feathers for a crumb. You can do better: a real meal!",
      "⚠️ Without food, Francis won't make it through the day. The ball's in your court, keeper.",
      "🐔 « Cluck... so hungry... » Francis's whisper fades. React before it's too late!",
    ],
    sante: [
      "🤒 Francis coughs, sneezes and shivers. His health is collapsing. A cure, quick!",
      "💊 Francis's thermometer is bursting! Without care, it's the end. Will you help?",
      "🏥 Francis sees double and can barely stand. Illness is winning. Step in!",
      "😷 « I think I'm coming down with something... » says Francis, paler than an egg. Heal him!",
      "💀 Illness is consuming Francis. Do you really want him to join the great coop in the sky?",
      "🤧 Achoo! Francis is spreading germs across the whole yard. A remedy is needed!",
      "🩺 The hen doctor is clear: without immediate care, Francis won't last. Your move!",
      "😖 Francis drags himself, feverish and weak. You won't abandon him sick, will you?",
      "⚕️ Critical health! Francis's little heart beats weaker and weaker. Heal him fast!",
      "🌡️ Francis is burning with fever. A little more and it'll be too late. A remedy, keeper!",
      "😩 « My feathers fall, my comb pales... » Francis complains. Illness is taking him!",
      "🆘 Health emergency! Francis needs care NOW, not tomorrow.",
      "🐔 Francis is so sick he forgot how to crow. Give him his health back!",
      "💔 Seeing Francis suffer like this is heartbreaking. One cure and he revives. What are you waiting for?",
      "😵 Francis is delirious, talking to the scarecrows. The fever rises. Heal him urgently!",
      "🤒 The rooster's cold is turning into coop pneumonia. Act before tragedy!",
      "⏳ Francis's health races toward the fatal zero. You can still save it all.",
      "🩹 A small cure would save Francis. Will you let him waste away?",
      "😢 Francis whispers: « Tell the yard... I loved them... » NO! Heal him, quick!",
      "⚠️ Without action, illness will claim Francis today. It's your decision.",
    ],
    energie: [
      "😴 Francis collapses with fatigue, eyelids heavy. Quick, to bed before exhaustion!",
      "🥱 « I can't go on... » yawns Francis, staggering. Send him to sleep urgently!",
      "🔋 Francis's battery: 1%. One more push and he shuts down. Off to bed!",
      "💤 Francis is literally nodding off. Exhaustion looms. Lay him down!",
      "💀 Death by exhaustion imminent! Francis needs sleep or it's the end.",
      "😩 Francis hasn't the strength to lift a feather. Sleep is vital. Now!",
      "🛌 « Just five minutes... » begs Francis, drained. Give him real rest!",
      "😵‍💫 Head spinning, legs limp: Francis is near total exhaustion. Bed, quick!",
      "⏳ Francis's energy hits zero. Without sleep, he won't get back up.",
      "🥱 Francis falls asleep standing among the hens. Put him to bed before disaster!",
      "😴 Francis confuses day and night, he's so wiped out. Rest, urgently!",
      "🆘 Critical exhaustion! Francis will collapse for good if you don't act.",
      "🐔 Even morning crowing is too much effort for Francis. Let him sleep, quick!",
      "💔 Francis fights to keep his eyes open. A good nap would save him. Act!",
      "😪 « I'm so tired I'm dreaming awake... » says Francis. Lay him down before exhaustion!",
      "🌙 Night falls and Francis falls with it. Vital sleep required!",
      "⚠️ Without immediate rest, exhaustion will take Francis. It's up to you.",
      "🛏️ The straw bed calls Francis desperately. Answer the call before it's too late!",
      "😴 Francis is already snoring upright. Lay him down before fatigue wins for good.",
      "🥱 One last yawn before the big sleep? Not if you send him to bed NOW!",
    ],
    jeu: [
      "🎮 Francis goes in circles, eyes empty with boredom. Play with him before he gets depressed!",
      "🥏 « Are we never playing again?... » sighs Francis, glum. A little game?",
      "😑 Boredom gnaws at Francis. Combined with loneliness, it gets dangerous. Distract him!",
      "🪁 Francis has stared at nothing for hours. Save him from deadly boredom!",
      "💀 Boredom + lack of love = danger! Francis needs fun AND cuddles. Quick!",
      "🎲 Francis forgot what fun feels like. Remind him with a good game!",
      "😩 « Rooster life is so dull... » Francis laments. Liven up his day!",
      "🃏 Francis yawns with boredom till his beak unhinges. A round to wake him?",
      "⚽ Even pebbles are more fun than Francis's routine. Change that!",
      "😶 Francis sinks into gloom. Play is his cure. Will you offer it?",
      "🎯 Boredom lurks, depression prowls. Francis needs you to have fun!",
      "🐔 « I'm so bored I'm counting dust specks... » Help Francis!",
      "🥱 Time drags on for Francis, endlessly. A game would revive his joy!",
      "💔 A bored rooster is a sad rooster. And a sad rooster is fragile. Play!",
      "🎈 Francis dreams of adventure but is stuck in boredom. Be his playmate!",
      "😪 Depression rears its beak. Distract Francis before it settles in for good!",
      "🎪 The yard has become a desert of boredom for Francis. Bring back the fun!",
      "⏳ Boredom wears Francis down day by day. A bit of play and he revives. What are you waiting for?",
      "🐓 Francis envies the playing chicks. Give him his fun fix before the blues!",
      "😔 « What's the point... » murmurs Francis, overcome by boredom. Prove life is fun!",
    ],
    amour: [
      "💕 Francis feels all alone in the world... A cuddle before his little heart gives out?",
      "😢 « Nobody loves me... » sniffles Francis. Prove him wrong with a big hug!",
      "💔 Francis's heart aches with loneliness. Combined with boredom, it's critical. Cuddle him!",
      "🥺 Francis begs for affection with his big eyes. Will you turn him away?",
      "💀 Loneliness + boredom = deadly danger! Francis needs love NOW.",
      "🫂 Francis hasn't had a cuddle in so long... Fix that fast!",
      "😿 « Am I really so unlovable? » wonders Francis, spirits at zero. Reassure him!",
      "💗 Francis's love tank is empty. Refill it before he gets depressed!",
      "🐔 Francis watches the hen couples enviously. Offer him a little tenderness!",
      "😞 Loneliness weighs on Francis's feathers. One cuddle changes everything. Go!",
      "💞 Francis is heartsick with no one to comfort him... except you. Cuddle him!",
      "🥀 Without love, Francis wilts like a forgotten flower. Shower him with tenderness!",
      "😔 « A little cuddle, is that too much to ask? » sighs Francis. Answer his call!",
      "💔 An unloved rooster is a rooster in danger. Show Francis he matters to you!",
      "🫀 Francis's little heart beats sadly, starved of affection. Comfort him quick!",
      "😢 Francis cries in his corner of the coop. Dry his tears with a cuddle!",
      "💕 « Do you still love me, say? » asks Francis, anxious. Show him you do!",
      "⏳ Lack of love wears Francis down day by day. Cuddle him before tragedy!",
      "🐓 Francis needs to feel loved to live. Are you there for him?",
      "😿 Deadly loneliness approaching... One cuddle from you, and Francis loves life again!",
    ],
    hygiene: [
      "🚿 Francis is wallowing in filth... His health is already suffering. A shower, quick!",
      "🦠 Germs are partying on Francis! With his fragile health, it's risky. Clean him!",
      "🤢 « It smells like stale rooster in here... » Even the flies flee Francis. Shower, urgently!",
      "💀 Filth + low health = imminent sepsis! Wash Francis before infection.",
      "🧼 Francis is so dirty you can't see his lovely feathers. A good wash is in order!",
      "😷 Dirt is eating away at Francis's health. The combo is deadly. Clean him now!",
      "🪣 Francis is wading in his own filth. Give him a life-saving bath!",
      "🐔 « I scratch and scratch... » Francis is infested. A shower would save him!",
      "🦟 The whole yard holds its nose. Francis needs a big clean, quick!",
      "⚠️ Hygiene at rock bottom, health following: Francis risks infection. Act!",
      "😖 Francis feels dirty and miserable. A little grooming and he revives. Go!",
      "🧽 Filth clings to Francis's feathers like a curse. Break it with a shower!",
      "💔 A grimy rooster is a rooster at risk of infection. Save Francis, wash him!",
      "🚿 « Help, I'm all sticky! » cries Francis. Answer his cleanliness call!",
      "🦠 Bacteria are nibbling at Francis's health. The shower is his shield. Use it!",
      "😵 Francis is catching a cold from being so dirty. Clean him before sepsis!",
      "🪥 Francis dreams of being clean and handsome again. Grant his wish before the health drama!",
      "⏳ Filth wears Francis down and his health drops with it. An urgent wash would save him.",
      "🐓 Francis daren't show himself to the hens, he's so dirty. And his health pays the price!",
      "😢 « Will I end up eaten by germs? » worries Francis. Not if you wash him, quick!",
    ],
};

// ── Sélection d'un message aléatoire selon la clé + la langue ──
function pick(key: string, lang: string): string {
  const dict: Record<string, string[]> = (lang === 'fr') ? (FR as any) : (EN as any)
  const arr = dict[key] || dict['happy']
  return arr[Math.floor(Math.random() * arr.length)]
}

async function sendTelegram(token: string, chatId: string, text: string, lang: string) {
  const url = `https://api.telegram.org/bot${token}/sendMessage`
  const btn = lang === 'fr' ? '▶️ Voir Francis' : '▶️ See Francis'
  await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      reply_markup: { inline_keyboard: [[ { text: btn, url: 'https://t.me/FrancisLeCoqBot/Tamagotchi' } ]] }
    })
  })
}

Deno.serve(async (req) => {
  const secret = Deno.env.get('CRON_SECRET')
  if (!secret || req.headers.get('x-cron-secret') !== secret) return new Response('forbidden', { status: 403 })
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  )
  const TOKEN = Deno.env.get('BOT_TOKEN')!   // ← ton secret s'appelle BOT_TOKEN

  const { data: pets, error } = await supabase
    .from('pet_state')
    .select('*')
    .eq('notifs_on', true)
    .eq('est_mort', false)

  if (error) return new Response(JSON.stringify({ error: error.message }), { status: 500 })

  const now = Date.now()
  let sent = 0

  for (const p of pets ?? []) {
    // Mêmes calculs que updateStats() dans engine.js, plafond de 30 h compris.
    const elapsed = Math.min(30, (now - new Date(p.derniere_update).getTime()) / 3600000)
    if (elapsed <= 0) continue
    const m = STAGE_MULT[p.stade ?? 0] ?? 1
    // Endormi : il récupère son énergie et les autres jauges baissent à peine.
    const r = p.is_sleeping
      ? { faim: 2 * m, sante: -2, energie: -15, hygiene: 0.5, amour: 0.3, jeu: 0 }
      : { faim: RATES.faim * m, sante: RATES.sante * m, energie: RATES.energie * m, hygiene: RATES.hygiene * m, amour: RATES.amour * m, jeu: RATES.jeu * m }

    const faim    = cl(p.faim    - elapsed * r.faim)
    const sante   = cl(p.sante   - elapsed * r.sante)
    const energie = cl(p.energie - elapsed * r.energie)
    const hygiene = cl(p.hygiene - elapsed * r.hygiene)
    const amour   = cl(p.amour   - elapsed * r.amour)
    const jeu     = cl((p.jeu ?? 50) - elapsed * r.jeu)

    // Jauge la plus critique sous son seuil
    let critique: string | null = null
    let minRatio = 1
    const candidates: [string, number, number][] = [
      ['faim', faim, SEUIL_DIRECT],
      ['sante', sante, SEUIL_DIRECT],
      ['energie', energie, SEUIL_DIRECT],
      ['jeu', jeu, SEUIL_PAIRE],
      ['amour', amour, SEUIL_PAIRE],
      ['hygiene', hygiene, SEUIL_PAIRE],
    ]
    for (const [k, v, seuil] of candidates) {
      if (v < seuil) { const r = v / seuil; if (r < minRatio) { minRatio = r; critique = k } }
    }

    const lang = (p.lang === 'fr') ? 'fr' : 'en'
    const sinceH = p.last_notified_at ? (now - new Date(p.last_notified_at).getTime()) / 3600000 : 999

    // ── Détection de la MORT côté serveur (mêmes 5 conditions que engine.js) ──
    // Le jeu était vivant à la dernière sauvegarde, mais le recalcul peut franchir un
    // seuil mortel pendant que l'app est fermée. On envoie alors UN message d'adieu,
    // on marque est_mort = true, et on ne renotifie plus jamais ce joueur.
    const isDead =
      faim <= 0 || sante <= 0 || energie <= 0 ||
      (jeu < 10 && amour < 10) ||
      (sante < 10 && hygiene < 10)

    if (isDead) {
      try {
        await sendTelegram(TOKEN, p.telegram_id, pick('adieu', lang), lang)
        await supabase.from('pet_state')
          .update({ est_mort: true, last_notified_at: new Date().toISOString() })
          .eq('telegram_id', p.telegram_id)
        sent++
      } catch (e) {
        console.error('farewell error', p.telegram_id, String(e))
      }
      continue   // mort traitée : on ne va pas plus loin pour ce joueur
    }

    let messageKey: string | null = null
    if (critique) {
      messageKey = critique                       // alerte vitale : à chaque cycle, sans anti-spam
    } else if (sinceH >= POSITIVE_AFTER_HOURS) {
      messageKey = 'happy'                         // tout va bien + 6h de calme → message positif
    }
    if (!messageKey) continue

    try {
      await sendTelegram(TOKEN, p.telegram_id, pick(messageKey, lang), lang)
      await supabase.from('pet_state')
        .update({ last_notified_at: new Date().toISOString() })
        .eq('telegram_id', p.telegram_id)
      sent++
    } catch (e) {
      console.error('send error', p.telegram_id, String(e))
    }
  }

  return new Response(JSON.stringify({ ok: true, checked: pets?.length ?? 0, sent }))
})