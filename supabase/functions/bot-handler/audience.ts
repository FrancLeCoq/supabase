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
const NAMES: Record<Net, string> = { telegram: '💬 <b>The Chicken Coop</b>', threads: '🧵 <b>Threads</b>', x: '𝕏', facebook: '📘 <b>Facebook</b>', instagram: '📸 <b>Instagram</b>', tiktok: '🎵 <b>TikTok</b>', youtube: '▶️ <b>YouTube</b>' }
const FROM: Record<string, string> = { x: 'X', facebook: 'Facebook', instagram: 'Instagram', threads: 'Threads', tiktok: 'TikTok', youtube: 'YouTube', telegram: 'Telegram', recherche: 'moteurs de recherche', direct: 'accès direct', autre: 'autres sites' }
const num = (n: number) => n.toLocaleString('fr-FR').replace(/\s/g, ' '), many = (n: number, one: string, more = one.replace(/(\S+)/, '$1s')) => '<b>' + num(n) + '</b> ' + (Math.abs(n) > 1 ? more : one)
const HEAD = '📊 <b>Audience d\'hier</b>', WAIT = HEAD + '\n\n⏳ Je relève les chiffres, quelques secondes…'

function site(kept: Days): string {
  const d = kept[dayOf(1)] || {}, now = kept[dayOf(0)]?.visiteurs || 0
  const top = (kind: string, names: Record<string, string>) => Object.entries(d).filter(([k]) => k.startsWith(kind + ':')).sort((a, b) => b[1] - a[1]).map(([k, n]) => ({ n, name: names[k.slice(kind.length + 1)] || k })), games = top('joue', SITE_GAMES), from = top('de', FROM)
  return '🌐 <b>Site internet</b>\n' + [
    dayOf(1) < SINCE ? '🆕 Compteur posé aujourd\'hui : le premier bilan arrive demain.' : dayOf(1) === SINCE ? '👥 ' + many(d.visiteurs || 0, 'visiteur') + ' · 👁 ' + many(d.vues || 0, 'page vue', 'pages vues') + ' (compteur posé à 14 h 45)' : '👥 ' + many(d.visiteurs || 0, 'visiteur') + ' · 👁 ' + many(d.vues || 0, 'page vue', 'pages vues'),
    games.length ? '🎮 ' + many(games.reduce((s, g) => s + g.n, 0), 'partie lancée', 'parties lancées') + ' : ' + games.slice(0, 3).map((g) => g.name + ' ' + num(g.n)).join(', ') : '',
    from.length ? '↗️ Venus de : ' + from.slice(0, 4).map((f) => f.name + ' ' + num(f.n)).join(', ') : '',
    now ? '⏳ Aujourd\'hui, pour l\'instant : ' + many(now, 'visiteur') : '',
  ].filter(Boolean).join('\n')
}
function net(raw: Stat, kept: Days): string {
  if (raw.error) return NAMES[raw.net] + '\n⚠️ ' + esc(raw.error.replace(/[.\s]+$/, '')) + '.'
  const s = compare(raw, kept), fans = s.net === 'telegram' ? 'membre' : 'abonné', gain = s.gain ? ' (' + (s.gain > 0 ? '+' : '−') + num(Math.abs(s.gain)) + ' hier)' : ''
  const posts = s.posts === undefined ? '' : s.net === 'x' ? many(s.posts, 'post') : many(s.posts, 'vidéo')
  const seen = s.views === undefined ? '' : s.own ? (s.posts ? '👁 ' + many(s.views, 'vue') + ' sur ' + posts + ' d\'hier' : '👁 Rien publié hier') : '👁 ' + many(s.views, 'vue') + (s.posts ? ' · ' + posts : '')
  return NAMES[s.net] + '\n' + [
    seen, s.reach === undefined ? '' : '📣 ' + many(s.reach, 'personne touchée', 'personnes touchées'),
    s.visits === undefined ? s.net === 'threads' ? '👤 Visites d\'hier pas encore données' : '' : '👤 ' + many(s.visits, 'visite de ton profil', 'visites de ton profil'),
    s.followers === undefined ? '' : '👥 ' + many(s.followers, fans) + gain,
  ].filter(Boolean).join(' · ')
}
async function panel(token: string): Promise<Panel> {
  const stats = await readNets(token), kept = await days()
  const date = new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(dayOf(1) + 'T12:00:00Z'))
  const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', hour: '2-digit', hourCycle: 'h23' }).format(new Date()))
  return {
    text: HEAD + ' · ' + date + '\n\n' + [kept ? site(kept) : '🌐 <b>Site internet</b>\n⚠️ Base injoignable, réessaie dans un instant.', ...stats.map((s) => net(s, kept || {}))].join('\n\n')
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
