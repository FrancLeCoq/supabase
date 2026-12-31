// ================================================================
//  audience.ts — /audience (owner) : l'audience d'hier, sur le site web et sur chaque reseau qui la donne.
//    au:go : releve a nouveau, sur place
// ================================================================
import { esc } from '../_shared/ai.ts'
import { compare, dayOf, type Days, days, type Net, readNets, type Stat } from '../_shared/audience.ts'
import { OWNER_ID, tg } from '../_shared/publish.ts'
import { SITE_GAMES } from '../_shared/site-games.ts'
import { btn, type Panel, show } from './panels.ts'

const SITE = 'https://franclecoq.github.io/', SINCE = '2026-12-31'   // premier jour du compteur du site
const NAMES: Record<Net, string> = { x: '𝕏', tiktok: '🎵 <b>TikTok</b>', youtube: '▶️ <b>YouTube</b>', threads: '🧵 <b>Threads</b>', facebook: '📘 <b>Facebook</b>', instagram: '📸 <b>Instagram</b>', telegram: '💬 <b>The Chicken Coop</b>' }   // dans l'ordre du message
const FROM: Record<string, string> = { x: 'X', facebook: 'Facebook', instagram: 'Instagram', threads: 'Threads', tiktok: 'TikTok', youtube: 'YouTube', telegram: 'Telegram', recherche: 'moteurs de recherche', direct: 'accès direct', autre: 'autres sites' }
const num = (n: number) => n.toLocaleString('fr-FR').replace(/\s/g, ' '), many = (n: number, one: string, more = one.replace(/(\S+)/, '$1s')) => '<b>' + num(n) + '</b> ' + (Math.abs(n) > 1 ? more : one)
const HEAD = '📊 <b>Audience d\'hier</b>', HOURS = '🕛 De 00h00 à 23h59', WAIT = HEAD + '\n\n⏳ Je relève les chiffres, quelques secondes…'

function site(kept: Days): string {
  const d = kept[dayOf(1)] || {}
  const top = (kind: string, names: Record<string, string>) => Object.entries(d).filter(([k]) => k.startsWith(kind + ':')).sort((a, b) => b[1] - a[1]).map(([k, n]) => ({ n, name: names[k.slice(kind.length + 1)] || k })), games = top('joue', SITE_GAMES), from = top('de', FROM)
  return '🌐 <b>Site internet</b> : ' + [
    dayOf(1) < SINCE ? 'premier bilan demain' : many(d.visiteurs || 0, 'visiteur') + ', ' + many(d.vues || 0, 'page vue', 'pages vues') + (dayOf(1) === SINCE ? ' (compteur posé à 14h45)' : ''),
    games.length ? '🎮 ' + many(games.reduce((s, g) => s + g.n, 0), 'partie lancée', 'parties lancées') + ' : ' + games.slice(0, 3).map((g) => g.name + ' ' + num(g.n)).join(', ') : '',
    from.length ? '↗️ Venus de : ' + from.slice(0, 4).map((f) => f.name + ' ' + num(f.n)).join(', ') : '',
  ].filter(Boolean).join('\n')
}
function net(raw: Stat, kept: Days): string {
  if (raw.error) return NAMES[raw.net] + ' : ⚠️ ' + esc(raw.error.replace(/[.\s]+$/, '')) + '.'
  const s = compare(raw, kept), fans = s.net === 'telegram' ? 'membre' : 'abonné', gain = s.gain ? ' (' + (s.gain > 0 ? '+' : '−') + num(Math.abs(s.gain)) + ')' : ''
  const posts = s.posts === undefined ? '' : s.net === 'x' ? many(s.posts, 'post') : many(s.posts, 'vidéo')
  return NAMES[s.net] + ' : ' + [
    // own : seules les vues des posts de la veille sont connues ; sinon celles de tous les posts.
    s.views === undefined ? '' : s.own ? (s.posts ? many(s.views, 'vue') + ' sur ' + posts : 'rien publié') : many(s.views, 'vue') + (s.posts ? ', ' + posts + (s.posts > 1 ? ' publié' + (s.net === 'x' ? '' : 'e') + 's' : ' publié' + (s.net === 'x' ? '' : 'e')) : ''),
    s.reach === undefined ? '' : many(s.reach, 'personne touchée', 'personnes touchées'),
    s.visits === undefined ? s.net === 'threads' ? 'visites d\'hier pas encore données' : '' : many(s.visits, 'visite de ton profil', 'visites de ton profil') + (s.net === 'threads' ? ' <i>(9h à 9h)</i>' : ''),   // journee de Meta
    s.followers === undefined ? '' : many(s.followers, fans) + gain,
  ].filter(Boolean).join(', ')
}
async function panel(token: string): Promise<Panel> {
  const stats = await readNets(token), kept = await days(), order = Object.keys(NAMES)
  const date = new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(dayOf(1) + 'T12:00:00Z'))
  const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', hour: '2-digit', hourCycle: 'h23' }).format(new Date()))
  return {
    text: HEAD + ' · ' + date + '\n' + HOURS + '\n\n' + (kept ? site(kept) : '🌐 <b>Site internet</b> : ⚠️ base injoignable, réessaie dans un instant.') + '\n\n' + stats.sort((a, b) => order.indexOf(a.net) - order.indexOf(b.net)).map((s) => net(s, kept || {})).join('\n')
      + (hour < 10 ? '\n\n<i>Les réseaux livrent leurs chiffres dans la matinée : avant 10 h, ceux d\'hier peuvent manquer.</i>' : ''),
    rows: [btn('🔄 Actualiser', 'au:go'), [{ text: '🙈 Ne pas compter mes visites', url: SITE + 'mentions.html#compteur' }]],
  }
}
export async function audience(token: string): Promise<void> {
  const sent = await tg(token, 'sendMessage', { chat_id: OWNER_ID, parse_mode: 'HTML', text: WAIT })
  await show(token, await panel(token), sent?.message_id ? sent : undefined)
}
export async function audienceButton(token: string, message: any): Promise<void> {
  // Telegram refuse un message inchange : un double appui ne releve pas deux fois.
  if (await tg(token, 'editMessageText', { chat_id: OWNER_ID, message_id: message.message_id, parse_mode: 'HTML', text: WAIT })) await show(token, await panel(token), message)
}
// Controle (x-cron-secret) : le texte que /audience montrerait, sans rien envoyer.
export const audienceStatus = async (token: string): Promise<unknown> => ({ text: (await panel(token)).text })
