// ================================================================
//  help.ts — /commandes (owner) : ses commandes, les horaires et les modeles d'IA, dans un seul message.
//    cm:menu | cm:hours | cm:ai : boutons
//  La meme liste remplit le menu « / » de Telegram, pour le owner seul (setMyCommands).
// ================================================================
import { OWNER_ID, tg } from '../_shared/publish.ts'
import { btn, show } from './panels.ts'

// Commande, texte du menu « / », detail dans /commandes.
const COMMANDS: [string, string, string][] = [
  ['postauto', 'Post écrit par le bot', 'Post écrit par le bot : F1, MotoGP, World Roost, French Coop, Crypto, X, people, tendances, post fun et $FRANC'],
  ['post', 'Ton post, tout de suite ou plus tard', 'Ta photo, ta vidéo ou ton texte, sur les réseaux de ton choix, tout de suite ou plus tard. Le bouton « 🗓 Programmés » montre ce qui attend'],
  ['podcast', 'Podcast sur ton sujet', 'Un podcast à deux voix sur ton sujet (1, 1 min 30 ou 2 min) : tu relis, tu écoutes, puis tu publies. ⚙️ Auto règle le matin, la mi-journée et la soirée : durées et canaux de chacun, voix. Aussi : retirer un podcast'],
  ['delete', 'Supprimer une actu publiée', 'Supprimer une actu des dernières 48 h, partout ou sur les réseaux de ton choix'],
  ['audience', 'Ton audience d\'hier', 'L\'audience d\'hier : visiteurs du site internet, vues et abonnés de chaque réseau qui les donne'],
  ['focus', 'Mettre un sujet en avant', 'Mettre un sujet en avant dans une rubrique, pour la durée de ton choix'],
  ['stop', 'Arrêter ou relancer', 'Arrêter ou relancer : publications du Chicken Coop et du Golden Rooster, réponses de Francis, mode secrétaire'],
  ['reseaux', 'Tes réseaux reliés', 'Threads, Facebook, X, Instagram, TikTok et YouTube : voir ce qui est relié, relier ou changer de compte'],
  ['setup', 'Messages épinglés des sujets', 'Messages épinglés de chaque sujet : mettre à jour sur place, ou republier'],
  ['commandes', 'Toutes les commandes et les horaires', 'Cette liste, les horaires et les modèles IA'],
]
const LIST = '🛠️ <b>Tes ' + COMMANDS.length + ' commandes</b>\n\n' + COMMANDS.map(([c, , t]) => '/' + c + '\n' + t).join('\n\n') + '\n\n'
  + '👥 <b>Pour tout le monde</b>\n'
  + '/start · /help · /rules · /status · /ca · /nodm\n'
  + '/spicy (= /holders) : accès au Golden Rooster\n'
  + '/connect · /connecton · /connectsolana · /disconnect : wallet\n'
  + '/buystars · /cashback : Stars et cashback\n'
  + '/en · /fr : langue · /play · /skip : jeux'
const HOURS =
  `🕒 <b>Programme journalier d'envoi</b>\n<i>(heure de Paris)</i>\n\n` +
  `<b>1️⃣ The Chicken Coop 🇬🇧🇫🇷</b> (bilingue)\n<i>+1 à 15 min, au hasard chaque jour</i>\n` +
  `07h00 — 🎙️ Podcast du matin (à l'heure pile)\n` +
  `07h55 — ⏰ Crypto Morning\n` +
  `08h50 — 🌍 World Roost · Matin\n` +
  `09h45 — 📉 Plus forte baisse crypto (Top 500)\n` +
  `10h40 — 🌍 World Roost · Éco\n` +
  `11h35 — 🇫🇷 Le Coq de Midi\n` +
  `12h30 — 🌞 Crypto Midday\n` +
  `13h25 — 🌍 World Roost · Midi\n` +
  `14h00 — 🎙️ Podcast de la mi-journée (à l'heure pile)\n` +
  `14h20 — 🏁 Actu F1 ou MotoGP (sans redite sur 7 jours, sauf complément)\n` +
  `15h15 — 🇪🇺 Le Cocorico Express\n` +
  `16h10 — 🌍 World Roost · Tech\n` +
  `17h05 — 🚀 Plus forte hausse crypto (Top 500)\n` +
  `18h00 — 🌍 World Roost · Soir\n` +
  `18h55 — 📸 Photo Hot Wings (NAS)\n` +
  `19h50 — 🌆 Crypto Evening\n` +
  `20h45 — 🇫🇷🌙 Le Cocorico du Soir · French Coop\n` +
  `21h40 — 📸 Photo du soir Hot Wings (NAS)\n` +
  `22h30 — 🎙️ Podcast du soir (à l'heure pile)\n\n` +
  `<b>🧵 Threads</b>, <b>𝕏</b>, <b>📘 Facebook</b> et <b>📸 Instagram</b> : les actus toujours en français, tes /post tels que tu les écris\nWorld Roost, French Coop et Crypto Coop : 5 à 40 min après Telegram, au hasard. Instagram : les actus avec photo, donc Crypto Morning et Midday seulement. X : 280 caractères au plus, ou le texte entier avec X payant (détecté chaque soir, ou dans /reseaux).\nLongueur des actus : /postauto, « 🔢 Nb de caractères ». Leur titre est écrit sur la photo.\n<b>✏️ Retoucher le texte</b> : avant de publier un /postauto, sous le choix des réseaux. Tu corriges le français, l'anglais suit\nInstagram : les actus avec photo, et tes photos ou vidéos de /post\n<b>🎵 TikTok</b> et <b>▶️ YouTube</b> : seulement les vidéos que tu envoies toi-même. YouTube : si Buffer refuse l'envoi automatique, son appli te prévient et tu termines sur ton téléphone\n<b>🤖 Vidéo faite par IA</b> : /post te le demande, puis chaque réseau reçoit la mention\n\n` +
  `<b>🎙️ Podcasts</b> (FR et EN, 1 min 30 environ, quatre grandes actus)\nPréparés 45 min avant. Les trois vont sur le site et dans le General, avec les deux lecteurs 🇫🇷 🇬🇧. Le matin et le soir partent aussi en vidéo, en français, sur Threads, Facebook, X, Instagram et TikTok. Réglages de chaque point : /podcast, ⚙️ Auto\n\n` +
  `<b>2️⃣ Golden Rooster 🔞</b>\n<i>Hot News : +1 à 15 min, au hasard chaque jour</i>\n` +
  `10h10 — 🌶️ Hot News · Matin\n` +
  `13h10 — 🌶️ Hot News · Midi\n` +
  `20h10 — 🌶️ Hot News · Soir\n` +
  `🖼️ Feed images : chaque heure, de 8h à 22h (via le NAS)\n` +
  `\n` +
  `<b>ℹ️ Interne (toi seul)</b>\n` +
  `22h55 — 📊 Rapport quotidien\n` +
  `🧠 Actus automatiques : le bot part des titres de la presse et lit les articles (Google en secours). Seulement du jour ou de la veille (F1 et MotoGP : 3 jours). Un fait déjà publié depuis 7 jours, ou dans tes /post, même programmés, n'est pas répété ; une vraie suite ou un nouveau sondage passe. Quand une grosse actu évolue, il cherche ce qui a changé depuis le dernier post. /focus force un sujet, /stop arrête une rubrique\n` +
  `Chaque nuit, entre 3h et 4h30 — 🧹 Nettoyage de Supabase (actus de plus de 7 jours, brouillons et conversations de plus de 14 jours, traductions des actus de plus de 60 jours ; les /setup sont gardés)`
const AI =
  `🤖 <b>Modèles Gemini par fonctionnalité</b>\n` +
  `<i>(sollicitations = passages programmés par jour)</i>\n\n` +
  `<b>1️⃣ Recherche web des actus</b> <i>(dans l'ordre)</i>\n` +
  `Gemini 2.5 Flash-Lite <i>(20/jour, puis ignoré jusqu'à 9h)</i>\n` +
  `Gemini Robotics ER 2\nGemini Live 1 <i>(20/jour)</i>\n` +
  `Gemma 4 26B et 31B <i>(en alternance, jusqu'à 5 min)</i>\n\n` +
  `<b>2️⃣ Actus à la demande</b>\nMême liste, en commençant par Robotics ER 2. Tendances X : trends24.in, sans IA\n\n` +
  `<b>3️⃣ Gemini 3.5 Flash-Lite</b> — rédactions, choix des photos & réponses du bot\n` +
  `<i>(repli automatique sur 3.1 Flash-Lite)</i>\n\n` +
  `<b>4️⃣ Podcasts</b>\nTexte : Gemini Helium, Gemini 4 Hydrogen, puis 3.8 et 3.6 Flash\nVoix : 3.8 Flash TTS, puis 3.8 Flash-Lite, 3.1 et 2.5 <i>(10 par jour chacun ; 6 enregistrements par jour pour les points du jour)</i>`

const PAGES: Record<string, string> = { hours: HOURS, ai: AI }
const panel = (page = '') => PAGES[page] ? { text: PAGES[page], rows: [btn('↩️ Retour', 'cm:menu')] } : { text: LIST, rows: [[{ text: '🕒 Horaires', callback_data: 'cm:hours' }, { text: '🤖 Modèles IA', callback_data: 'cm:ai' }]] }
export const setCommands = async (token: string) => !!await tg(token, 'setMyCommands', { commands: COMMANDS.map(([command, description]) => ({ command, description })), scope: { type: 'chat', chat_id: Number(OWNER_ID) } })
export async function help(token: string): Promise<void> {
  await show(token, panel())
  await setCommands(token)
}
export const isHelp = (data: string) => /^cm:(menu|hours|ai)$/.test(data)
export const helpButton = (token: string, data: string, message: any) => show(token, panel(data.slice(3)), message)
