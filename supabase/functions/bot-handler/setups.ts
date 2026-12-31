// ================================================================
//  setups.ts — messages de presentation epingles dans chaque sujet de The Chicken Coop.
//  /setup (owner) : un panneau. Un sujet, puis « Mettre a jour » (corrige sur place, sans rien reposter) ou
//  « Republier » (nouveau message epingle, l'ancien est retire) ; ou tout mettre a jour d'un coup.
//    su:menu | su:all | su:pick:<sujet> | su:up:<sujet> | su:new:<sujet>
//  Les deux langues sont gardees dans setup_i18n (bouton 🇬🇧/🇫🇷). Le nettoyage de
//  nuit n'y touche jamais : seul « Republier » efface l'ancien.
// ================================================================
import { esc, tfetch } from '../_shared/ai.ts'
import { db, OWNER_ID, tg } from '../_shared/publish.ts'
import {
  BUY_FRANC_SOL_URL, BUY_FRANC_TON_URL, CASHBACK_DEEPLINK, CHICKENBLAST_URL, CHICKENFIGHT_URL, CHICKENHANG_URL, CHICKENMEMORY_URL,
  CHICKENMINE_URL, CHICKENREFLEX_URL, EGGCLICKER_URL, EGGSPONENTIAL_URL, FRANCRUN_URL, MASTERMIND_URL, MENU_DEEPLINK, MOTUS_URL,
  ORMUZ_URL, RULES_DEEPLINK, SITE_URL, SNAKE_URL, SOLITAIRE_URL, SPICY_DEEPLINK, SUDOKU_URL, TAMAGOTCHI_URL, WALLET_URL, WORDSEARCH_URL,
} from './menus.ts'
import { CHICKEN_COOP } from './telegram.ts'

type Rows = Array<Array<Record<string, string>>>
interface Setup { emoji: string; name: string; thread: number; home?: 'fr'; en: string; fr: string; enKb: Rows; frKb: Rows }

const MENU_EN = [{ text: '🐔 All games & Rooster Universe', url: MENU_DEEPLINK }]
const MENU_FR = [{ text: '🐔 Tous les jeux & univers Francis', url: MENU_DEEPLINK }]
const BUY_EN = [{ text: '💰 $Franc on SOL', url: BUY_FRANC_SOL_URL }, { text: '💰 $Franc on TON', url: BUY_FRANC_TON_URL }]
const BUY_FR = [{ text: '💰 $Franc sur SOL', url: BUY_FRANC_SOL_URL }, { text: '💰 $Franc sur TON', url: BUY_FRANC_TON_URL }]
const SITE_EN = [{ text: '🌐 Website', url: SITE_URL }], SITE_FR = [{ text: '🌐 Site web', url: SITE_URL }]
const WALLET = [{ text: '🔗 Wallet', url: WALLET_URL }, { text: '🔓 Cashback⭐', url: CASHBACK_DEEPLINK }]
const GAMES: Rows = [
  [{ text: '🐓 Tamagotchi', url: TAMAGOTCHI_URL }, { text: '🥚 EggClicker', url: EGGCLICKER_URL }],
  [{ text: '💥 Chicken Blast', url: CHICKENBLAST_URL }, { text: '📈 Eggsponential', url: EGGSPONENTIAL_URL }],
  [{ text: '🎯 Mastermind', url: MASTERMIND_URL }, { text: '🧠 Chicken Memory', url: CHICKENMEMORY_URL }],
  [{ text: '🥊 Chicken Fight', url: CHICKENFIGHT_URL }, { text: '⚡ Chicken Reflex', url: CHICKENREFLEX_URL }],
  [{ text: '🐍 Chicken Snake', url: SNAKE_URL }, { text: '🃏 Chicken Solitaire', url: SOLITAIRE_URL }],
  [{ text: '💣 Chicken Mine', url: CHICKENMINE_URL }, { text: '🧩 Sudoku', url: SUDOKU_URL }],
  [{ text: '🟢 Motus', url: MOTUS_URL }, { text: '🪝 Chicken Hang', url: CHICKENHANG_URL }],
  [{ text: '🔫 FrancRun', url: FRANCRUN_URL }, { text: '⛵ Ormuz', url: ORMUZ_URL }],
  [{ text: '🔍 Words searches', url: WORDSEARCH_URL }],
]

export const SETUPS: Record<string, Setup> = {
  coop: {
    emoji: '💬', name: 'General', thread: 1,
    en: `🐓 <b>Welcome to The Chicken Coop!</b>\n\n` +
      `The official home of <b>$FRANC by Francis the rooster</b> — a community memecoin with a whole universe of games. 🎮\n\n` +
      `Find your way around:\n` +
      `💰 <b>Crypto Coop</b> — non-stop crypto news, decoded\n` +
      `📰 <b>World Roost</b> — the world's biggest stories, every day\n` +
      `🇫🇷 <b>French Coop</b> — French and European news, in French first\n` +
      `🏁 <b>Formula 1</b> & 🏆 <b>MotoGP</b> — paddock news, race weekends, results and standings\n` +
      `🔥 <b>Hot Wings</b> — two gorgeous pictures a day\n` +
      `🎮 <b>Games</b> — play all of Francis' 17 mini-games\n` +
      `🔗 <b>Wallet</b> — connect & unlock the full experience\n\n` +
      `👉 <b>Everything is free in the Rooster Universe!</b>\n` +
      `💲 Unlock exclusive features across all our games. Hold just 1 $FRANC to unlock everything — it costs less than a cent!\n` +
      `💲 Not a holder yet? Unlock everything with ⭐ Stars and get $FRANC cashback!\n\n` +
      `Have fun, be kind, and enjoy the coop! 🐔\n` +
      `🌐 Bilingual group: 🇬🇧🇫🇷 — write in English or French!`,
    enKb: [MENU_EN, [{ text: '📜 Game Rules', url: RULES_DEEPLINK }, { text: '🔗 Wallet', url: WALLET_URL }], BUY_EN, SITE_EN],
    fr: `🐓 <b>Bienvenue dans The Chicken Coop !</b>\n\n` +
      `La maison officielle de <b>$FRANC by Francis le coq</b> — un memecoin communautaire bilingue 🇬🇧🇫🇷 avec tout un univers de jeux. 🎮\n\n` +
      `Repère-toi facilement :\n` +
      `💰 <b>Crypto Coop</b> — l'actu crypto en continu, décryptée\n` +
      `📰 <b>World Roost</b> — les grandes actus internationales, chaque jour\n` +
      `🇫🇷 <b>French Coop</b> — l'actu française et européenne, en français d'abord\n` +
      `🏁 <b>Formula 1</b> & 🏆 <b>MotoGP</b> — le paddock, les week-ends de course, les résultats et les classements\n` +
      `🔥 <b>Hot Wings</b> — deux belles photos par jour\n` +
      `🎮 <b>Games</b> — les 17 mini-jeux à l'effigie du coq\n` +
      `🔗 <b>Wallet</b> — connecte-toi & débloque tout l'univers\n\n` +
      `👉 <b>Tout est gratuit dans l'univers du coq !</b>\n` +
      `💲 Débloque de belles fonctionnalités exclusives dans l'ensemble de nos jeux. Détiens seulement 1 $FRANC pour tout débloquer — moins d'un centime !\n` +
      `💲 Pas encore holder ? Débloque tout avec des ⭐ Stars et reçois du cashback $FRANC !\n\n` +
      `Amuse-toi, sois sympa, et profite du groupe ! 🐔\n` +
      `🌐 Groupe bilingue : 🇬🇧🇫🇷 — écris en français ou en anglais !`,
    frKb: [MENU_FR, [{ text: '📜 Règles des jeux', url: RULES_DEEPLINK }, { text: '🔗 Wallet', url: WALLET_URL }], BUY_FR, SITE_FR],
  },
  wallet: {
    emoji: '🔗', name: 'Wallet', thread: 405,
    en: `🔗 <b>UNLOCK THE FULL EXPERIENCE</b>\n\n` +
      `Hold just 1 $FRANC on <b>Solana</b> or <b>TON</b> to unlock every level, mode and bonus in all our games. It costs less than a cent!\n\n` +
      `Or unlock everything for life with ⭐ Stars and get a generous cashback.\n\n` +
      `<i>$FRANC detection is automatic. Tap a button below to connect or unlock 👇</i>`,
    enKb: [WALLET, BUY_EN, [{ text: '📊 Check my status', callback_data: 'status' }], MENU_EN],
    fr: `🔗 <b>DÉBLOQUE L'EXPÉRIENCE COMPLÈTE</b>\n\n` +
      `Détiens seulement 1 $FRANC sur <b>Solana</b> ou <b>TON</b> pour débloquer tous les niveaux, modes et bonus de tous nos jeux. Ça coûte moins d'un centime !\n\n` +
      `Ou débloque tout à vie avec des ⭐ Stars et reçois un généreux cashback.\n\n` +
      `<i>La détection du $FRANC est automatique. Touche un bouton ci-dessous pour te connecter ou débloquer 👇</i>`,
    frKb: [WALLET, BUY_FR, [{ text: '📊 Voir mon statut', callback_data: 'status' }], MENU_FR],
  },
  games: {
    emoji: '🎮', name: 'Games', thread: 1300,
    en: `🎉 <b>Welcome to Francis' Games Universe</b>\n\n` +
      `🐓 <b>Tamagotchi</b> — Keep Francis alive\n` +
      `🔫 <b>FrancRun</b> — Run. Dodge. Score.\n` +
      `⛵ <b>Ormuz</b> — Survive the crossing\n` +
      `🥚 <b>EggClicker</b> — Grow your empire\n` +
      `🧩 <b>Sudoku</b> — Solve. Compete. Earn.\n` +
      `🎯 <b>Mastermind</b> — Crack the code\n` +
      `🟢 <b>Motus</b> — Guess the hidden word\n` +
      `🐍 <b>Chicken Snake</b> — Slither. Gobble. Grow.\n` +
      `🔍 <b>Words searches</b> — Spot. Circle. Score.\n` +
      `🃏 <b>Chicken Solitaire</b> — Flip. Stack. Win.\n` +
      `🥊 <b>Chicken Fight</b> — Peck. Dodge. Knock out.\n` +
      `⚡ <b>Chicken Reflex</b> — Tap fast. Beat the clock.\n` +
      `🧠 <b>Chicken Memory</b> — Flip. Match. Remember.\n` +
      `📈 <b>Eggsponential</b> — Swipe. Merge. Grow.\n` +
      `💣 <b>Chicken Mine</b> — Open. Flag. Dodge the foxes.\n` +
      `🪝 <b>Chicken Hang</b> — Guess the word.\n` +
      `💥 <b>Chicken Blast</b> — Slide. Fill. Blast.`,
    enKb: [MENU_EN, ...GAMES, [{ text: '📜 Game Rules', url: RULES_DEEPLINK }]],
    fr: `🎉 <b>Bienvenue dans l'univers des jeux de Francis</b>\n\n` +
      `🐓 <b>Tamagotchi</b> — Garde Francis en vie\n` +
      `🔫 <b>FrancRun</b> — Cours. Esquive. Score.\n` +
      `⛵ <b>Ormuz</b> — Survis à la traversée\n` +
      `🥚 <b>EggClicker</b> — Bâtis ton empire\n` +
      `🧩 <b>Sudoku</b> — Résous. Rivalise. Gagne.\n` +
      `🎯 <b>Mastermind</b> — Casse le code\n` +
      `🟢 <b>Motus</b> — Devine le mot caché\n` +
      `🐍 <b>Chicken Snake</b> — Rampe. Gobe. Grandis.\n` +
      `🔍 <b>Words searches</b> — Repère. Entoure. Score.\n` +
      `🃏 <b>Chicken Solitaire</b> — Retourne. Empile. Gagne.\n` +
      `🥊 <b>Chicken Fight</b> — Frappe. Esquive. Assomme.\n` +
      `⚡ <b>Chicken Reflex</b> — Tape vite. Bats le chrono.\n` +
      `🧠 <b>Chicken Memory</b> — Retourne. Associe. Mémorise.\n` +
      `📈 <b>Eggsponential</b> — Glisse. Fusionne. Grandis.\n` +
      `💣 <b>Chicken Mine</b> — Ouvre. Marque. Évite les renards.\n` +
      `🪝 <b>Chicken Hang</b> — Devine le mot.\n` +
      `💥 <b>Chicken Blast</b> — Glisse. Remplis. Explose.`,
    frKb: [MENU_FR, ...GAMES, [{ text: '📜 Règles des jeux', url: RULES_DEEPLINK }]],
  },
  hotwings: {
    emoji: '🔥', name: 'Hot Wings', thread: 1488,
    en: `🌶️ <b>Hot Wings</b>\n\n` +
      `The spiciest corner of the coop: two gorgeous pictures a day, playful and flirty, always tasteful. 🔥\n\n` +
      `🕒 <b>Posted every day (Paris time):</b>\n` +
      `👉 18:55 — Picture of the day\n` +
      `👉 21:40 — Good evening picture\n\n` +
      `🔞 <b>Want it hotter?</b> Join <b>Golden Rooster</b>, our private group for adults (18+). It's free: new photos and videos from 8am to 10pm, and the adult-industry news at 10:10, 13:10 and 20:10.`,
    enKb: [[{ text: '🔞 Golden Rooster (18+)', url: SPICY_DEEPLINK }], [{ text: '🔗 Wallet', url: WALLET_URL }, { text: '🐔 Rooster Universe', url: MENU_DEEPLINK }]],
    fr: `🌶️ <b>Hot Wings</b>\n\n` +
      `Le coin le plus épicé du groupe : deux belles photos par jour, taquines et coquines, toujours avec classe. 🔥\n\n` +
      `🕒 <b>Diffusion chaque jour (heure de Paris) :</b>\n` +
      `👉 18:55 — Photo du jour\n` +
      `👉 21:40 — Photo de la soirée\n\n` +
      `🔞 <b>Envie de plus chaud ?</b> Rejoins <b>Golden Rooster</b>, notre groupe privé réservé aux adultes (18 ans et plus). C'est gratuit : de nouvelles photos et vidéos de 8h à 22h, et l'actu de l'industrie adulte à 10:10, 13:10 et 20:10.`,
    frKb: [[{ text: '🔞 Golden Rooster (18+)', url: SPICY_DEEPLINK }], [{ text: '🔗 Wallet', url: WALLET_URL }, { text: '🐔 Univers Francis', url: MENU_DEEPLINK }]],
  },
  crypto: {
    emoji: '⚡', name: 'Crypto Coop', thread: 1490,
    en: `💰 <b>Crypto Coop</b>\n\n` +
      `Non-stop crypto news, decoded for everyone: the biggest market moves, regulation, ETFs, hacks and adoption — plus the biggest 24h drop and the biggest 24h gain of the Top 500, and an end-of-day wrap. 🐓\n\n` +
      `🕒 <b>Posted every day (Paris time):</b>\n` +
      `👉 07:55 — GM / Morning\n` +
      `👉 09:45 — 📉 Biggest 24h drop (Top 500)\n` +
      `👉 12:30 — Midday\n` +
      `👉 17:05 — 🚀 Biggest 24h gain (Top 500)\n` +
      `👉 19:50 — Evening wrap`,
    enKb: [MENU_EN, BUY_EN],
    fr: `💰 <b>Crypto Cocorico</b>\n\n` +
      `L'actu crypto en continu, décryptée pour tous : les gros mouvements de marché, la régulation, les ETF, les hacks et l'adoption — plus la plus forte baisse et la plus forte hausse du Top 500 sur 24h, et un récap de fin de journée. 🐓\n\n` +
      `🕒 <b>Diffusion chaque jour (heure de Paris) :</b>\n` +
      `👉 07:55 — GM / Matin\n` +
      `👉 09:45 — 📉 Plus forte baisse sur 24h (Top 500)\n` +
      `👉 12:30 — Midi\n` +
      `👉 17:05 — 🚀 Plus forte hausse sur 24h (Top 500)\n` +
      `👉 19:50 — Récap du soir`,
    frKb: [MENU_FR, BUY_FR],
  },
  world: {
    emoji: '🌍', name: 'World Roost', thread: 1489,
    en: `📰 <b>World Roost</b>\n\n` +
      `The world's biggest stories, every day, clear and to the point: geopolitics, economy, tech and the evening brief — so you never miss what matters. 🌍\n\n` +
      `🕒 <b>Posted every day (Paris time):</b>\n` +
      `👉 08:50 — Wake-up brief\n` +
      `👉 10:40 — Cocorico Eco\n` +
      `👉 13:25 — Midday news\n` +
      `👉 16:10 — Cocorico Tech\n` +
      `👉 18:00 — The World Tonight`,
    enKb: [MENU_EN, BUY_EN],
    fr: `📰 <b>Le Chant du Monde</b>\n\n` +
      `Les grandes actus internationales, chaque jour, claires et à l'essentiel : géopolitique, économie, tech et le brief du soir — pour ne rien rater de ce qui compte. 🌍\n\n` +
      `🕒 <b>Diffusion chaque jour (heure de Paris) :</b>\n` +
      `👉 08:50 — Réveil Info\n` +
      `👉 10:40 — Cocorico Éco\n` +
      `👉 13:25 — Actu Midi\n` +
      `👉 16:10 — Cocorico Tech\n` +
      `👉 18:00 — Le Monde ce Soir`,
    frKb: [MENU_FR, BUY_FR],
  },
  french: {
    emoji: '🇫🇷', name: 'French Coop', thread: 2290, home: 'fr',
    en: `🇫🇷 <b>French Coop</b>\n\n` +
      `French and European news, every day, clear and to the point — the stories that matter to the French-speaking community. 🐓\n\n` +
      `🕒 <b>Posted every day (Paris time):</b>\n` +
      `👉 11:35 — 🇫🇷 Top French story\n` +
      `👉 15:15 — 🇪🇺 Top EU story\n` +
      `👉 20:45 — 🇫🇷 Top French story`,
    enKb: [MENU_EN, BUY_EN],
    fr: `🇫🇷 <b>French Coop</b>\n\n` +
      `L'actualité française et européenne, chaque jour, claire et à l'essentiel — l'info qui compte pour la communauté francophone. 🐓\n\n` +
      `🕒 <b>Diffusion chaque jour (heure de Paris) :</b>\n` +
      `👉 11:35 — 🇫🇷 Meilleure actu France\n` +
      `👉 15:15 — 🇪🇺 Meilleure actu Union Européenne\n` +
      `👉 20:45 — 🇫🇷 Meilleure actu France`,
    frKb: [MENU_FR, BUY_FR],
  },
}

// Texte et boutons affiches par defaut, avec le bouton de traduction (lu par bot-handler).
const view = (s: Setup) => s.home === 'fr'
  ? { text: s.fr, rows: [...s.frKb, [{ text: 'Translate in English 🇬🇧', callback_data: 'slangf:en' }]] }
  : { text: s.en, rows: [...s.enKb, [{ text: 'Translate in French 🇫🇷', callback_data: 'slang:fr' }]] }

const inThread = (s: Setup) => 'setup_i18n?chat_id=eq.' + CHICKEN_COOP + '&thread_id=eq.' + s.thread
async function current(s: Setup): Promise<any> {
  const res = await db(inThread(s) + '&select=message_id,en_kb,fr_kb&order=message_id.desc&limit=1')
  return res ? (await res.json())[0] : null
}
const save = (s: Setup, messageId: number) => db('setup_i18n', { method: 'POST', body: JSON.stringify({
  chat_id: CHICKEN_COOP, message_id: messageId, thread_id: s.thread, en_text: s.en, fr_text: s.fr, en_kb: s.enKb, fr_kb: s.frKb, updated_at: new Date().toISOString(),
}) }, 'resolution=merge-duplicates,return=minimal')

// Publie, epingle, puis retire l'ancien : desepingle, sans bouton de traduction, texte efface de Supabase.
export async function postSetup(token: string, s: Setup): Promise<string> {
  const { text, rows } = view(s), old = await current(s)
  const sent = await tg(token, 'sendMessage', { chat_id: CHICKEN_COOP, text, parse_mode: 'HTML', disable_web_page_preview: true,
    reply_markup: { inline_keyboard: rows }, ...(s.thread > 1 ? { message_thread_id: s.thread } : {}) })
  if (!sent?.message_id) return '❌ ' + s.name + ' : Telegram a refusé le message, l\'ancien reste en place.'
  await tg(token, 'pinChatMessage', { chat_id: CHICKEN_COOP, message_id: sent.message_id, disable_notification: true })
  if (!await save(s, sent.message_id)) return '⚠️ ' + s.name + ' : publié et épinglé, mais sa traduction n\'a pas été enregistrée. Fais « Mettre à jour ».'
  if (old) {
    await tg(token, 'unpinChatMessage', { chat_id: CHICKEN_COOP, message_id: old.message_id })
    await tg(token, 'editMessageReplyMarkup', { chat_id: CHICKEN_COOP, message_id: old.message_id, reply_markup: { inline_keyboard: (s.home === 'fr' ? old.fr_kb : old.en_kb) || [] } })
    await db(inThread(s) + '&message_id=neq.' + sent.message_id, { method: 'DELETE' })
  }
  return '✅ ' + s.name + ' : publié et épinglé' + (old ? ', l\'ancien est retiré.' : '.')
}

// Corrige sur place les messages deja epingles. Une ligne de resultat par sujet.
export async function refreshSetups(token: string, list = Object.values(SETUPS)): Promise<string[]> {
  const lines: string[] = []
  for (const s of list) {
    const row = await current(s), { text, rows } = view(s)
    if (!row) { lines.push('➖ ' + s.name + ' : jamais publié, fais « Republier »'); continue }
    let error = ''
    try {
      const res = await tfetch('https://api.telegram.org/bot' + token + '/editMessageText', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: CHICKEN_COOP, message_id: row.message_id, text, parse_mode: 'HTML', disable_web_page_preview: true, reply_markup: { inline_keyboard: rows } }) }, 15000)
      const j = await res.json()
      if (!j.ok && !/not modified/.test(j.description)) error = String(j.description).slice(0, 120)
    } catch (_) { error = 'Telegram ne répond pas' }
    if (error) { console.error('setup: maj', s.name, error); lines.push('❌ ' + s.name + ' : ' + (/not found/.test(error) ? 'message introuvable' : esc(error)) + ', fais « Republier »'); continue }
    lines.push(await save(s, row.message_id) ? '✅ ' + s.name : '⚠️ ' + s.name + ' : corrigé, mais traduction non enregistrée')
  }
  return lines
}

// -- Panneau /setup : le meme message change a chaque choix.
const button = (text: string, data: string) => ({ text, callback_data: 'su:' + data })
const back = [button('↩️ Retour', 'menu')]
function menu(): { text: string; rows: Rows } {
  const list = Object.entries(SETUPS).map(([key, s]) => button(s.emoji + ' ' + s.name, 'pick:' + key))
  return { text: '📌 <b>Messages épinglés</b>\n\n<b>Quel sujet ?</b>', rows: [...list.flatMap((_, i) => i % 2 ? [] : [list.slice(i, i + 2)]), [button('🔄 Tout mettre à jour', 'all')]] }
}
export async function setupMenu(token: string): Promise<void> {
  const { text, rows } = menu()
  await tg(token, 'sendMessage', { chat_id: OWNER_ID, text, parse_mode: 'HTML', reply_markup: { inline_keyboard: rows } })
}
export const isSetup = (data: string) => /^su:(menu|all|(pick|up|new):\w+)$/.test(data)
export async function setupButton(token: string, data: string, message: any): Promise<void> {
  const [, action, key] = data.split(':'), s = key && Object.hasOwn(SETUPS, key) ? SETUPS[key] : undefined
  const show = (text: string, rows: Rows = []) => tg(token, 'editMessageText', { chat_id: OWNER_ID, message_id: message.message_id, text, parse_mode: 'HTML', reply_markup: { inline_keyboard: rows } })
  if (action === 'menu') { const m = menu(); await show(m.text, m.rows); return }
  if (key && !s) return
  const title = s ? s.emoji + ' <b>' + s.name + '</b>' : '📌 <b>Tous les messages épinglés</b>'
  if (s && action === 'pick') {
    await show(title + '\n\n🔄 <b>Mettre à jour</b> : corrige le message déjà épinglé, sans rien reposter.\n📌 <b>Republier</b> : envoie un nouveau message dans le groupe, l\'épingle et retire l\'ancien.',
      [[button('🔄 Mettre à jour', 'up:' + key), button('📌 Republier', 'new:' + key)], back])
    return
  }
  // Double appui : Telegram refuse un message inchange, rien ne part deux fois.
  if (!await show(title + ' — ⏳ un instant…')) return
  await show(title + '\n\n' + (s && action === 'new' ? await postSetup(token, s) : (await refreshSetups(token, s ? [s] : undefined)).join('\n')), [back])
}
