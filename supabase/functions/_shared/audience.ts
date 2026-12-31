// ================================================================
//  _shared/audience.ts — l'audience de la veille : site web et comptes relies, pour /audience.
//
//  Site : table audience, remplie par site-visit. Threads (et Facebook, Instagram des qu'ils repondent) : leurs statistiques.
//  X, TikTok, YouTube : Buffer, qui relit chaque nuit les vues de tous les posts. Il ne connait que des totaux : les vues de la
//  veille sont l'ecart entre deux releves, d'ou keep(), appele aussi par daily-report. Pas encore d'ecart : les vues des posts du jour.
//  Un reseau qui ne donne pas ces chiffres (autorisation absente, page trop petite) n'est pas montre.
// ================================================================
import { gql, xAccount } from './buffer.ts'
import { API as FACEBOOK, facebookPage } from './facebook.ts'
import { instagram } from './instagram.ts'
import { COOP_CHAT_ID, db, tg } from './publish.ts'
import { accessError, meta } from './social.ts'
import { account, API as THREADS } from './threads.ts'

// followers : abonnes ou membres, maintenant. posts : publies la veille. error : le reseau aurait du repondre.
export interface Stat { net: Net; views?: number; reach?: number; visits?: number; followers?: number; posts?: number; own?: boolean; total?: { day: string; gap: number; n: Record<string, number> }; error?: string }   // own : vues des seuls posts de la veille ; total : par date de debut, a gap minutes de minuit
export type Net = 'telegram' | 'threads' | 'x' | 'facebook' | 'instagram' | 'tiktok' | 'youtube'
export type Days = Record<string, Record<string, number>>

const HOUR = 3600000, paris = (t: number) => new Date(t).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' })
export const dayOf = (ago = 0) => new Date(Date.parse(paris(Date.now()) + 'T12:00:00Z') - ago * 24 * HOUR).toISOString().slice(0, 10)
const midnight = (day: string) => [2, 1].map((h) => Date.parse(day + 'T00:00:00Z') - h * HOUR).find((t) => paris(t) === day && paris(t - 1) !== day)!
const unix = (day: string) => String(midnight(day) / 1000)

// Meta arrete ses journees vers 9 h du matin a Paris : celle de la veille se termine aujourd'hui.
const metaDay = (data: any): number | undefined => (data?.data?.[0]?.values || []).find((v: any) => paris(Date.parse(v.end_time)) === dayOf(0))?.value
const denied = (error: string) => /permission|\(#10\)|\(#100\)|\(#200\)/i.test(error)
const failed = (r: { error: string; expired: boolean }, site: string) => {
  if (r.error) console.error('audience:', site, r.error)   // un refus n'est pas affiche : il reste au journal
  return r.expired ? accessError(r.error, site) : denied(r.error) ? '' : r.error
}

async function threads(): Promise<Stat | null> {
  const a = await account()
  if (!a) return null
  const ask = (metric: string) => meta(THREADS + 'v1.0/' + a.id + '/threads_insights', { metric, access_token: a.token })
  const [v, f] = await Promise.all([ask('views'), ask('followers_count')]), error = failed(v, 'threads.com')
  return error ? { net: 'threads', error } : v.data ? { net: 'threads', visits: metaDay(v.data), followers: f.data?.data?.[0]?.total_value?.value } : null
}
async function facebook(): Promise<Stat | null> {
  const p = await facebookPage()
  if (!p) return null
  const ask = (metric: string) => meta(FACEBOOK + p.id + '/insights', { metric, period: 'day', since: unix(dayOf(2)), until: unix(dayOf(-1)), access_token: p.token })
  const [visits, views, who] = await Promise.all([ask('page_views_total'), ask('page_media_view'), meta(FACEBOOK + p.id, { fields: 'followers_count', access_token: p.token })])
  const error = failed(visits, 'facebook.com'), s: Stat = { net: 'facebook', visits: metaDay(visits.data), views: metaDay(views.data), followers: who.data?.followers_count }
  return error ? { net: 'facebook', error } : s.visits === undefined && s.views === undefined ? null : s   // Meta ne dit rien d'une page de moins de 100 abonnes
}
async function insta(): Promise<Stat | null> {
  const a = await instagram()
  if (!a) return null
  const ask = (metric: string) => meta(FACEBOOK + a.id + '/insights', { metric, period: 'day', metric_type: 'total_value', since: unix(dayOf(1)), until: unix(dayOf(0)), access_token: a.token })
  const [views, reach, visits, who] = await Promise.all([ask('views'), ask('reach'), ask('profile_views'), meta(FACEBOOK + a.id, { fields: 'followers_count', access_token: a.token })])
  const n = (r: { data: any }) => r.data?.data?.[0]?.total_value?.value as number | undefined, error = failed(views, 'instagram.com')
  return error ? { net: 'instagram', error } : n(views) === undefined ? null : { net: 'instagram', views: n(views), reach: n(reach), visits: n(visits), followers: who.data?.followers_count }
}
// Deux appels pour les trois : posts de la veille, et totaux. Sans le second, les vues de la veille restent.
// Buffer gratuit s'arrete a 31 jours : trois totaux, depuis trois jours de suite, pour que deux releves voisins en aient toujours un
// qui compte les memes posts.
const FROM = [29, 28, 27]
// Buffer relit les vues a des heures variables : un releve compte pour la journee dont la fin est la plus proche.
const closed = (at: number) => { const day = paris(at - 12 * HOUR); return { day, gap: Math.round(Math.abs(at - midnight(paris(midnight(day) + 36 * HOUR))) / 60000) } }
async function buffer(): Promise<Stat[]> {
  const x = await xAccount()
  if (!x) return []
  const nets = ([['x', x.id], ['tiktok', x.tt?.id], ['youtube', x.yt?.id]] as [Net, string | undefined][]).filter(([, id]) => id)
  const ask = (froms: number[], to: number) => {
    const all = nets.flatMap(([n, id]) => froms.map((from, i) => [n + i, { organizationId: x.org, channelIds: [id], startDateTime: new Date(from).toISOString(), endDateTime: new Date(to).toISOString() }] as const))
    return gql(x.token, 'query(' + all.map(([n]) => '$' + n + ': AggregatedPostMetricsInput!').join(', ') + ') { ' + all.map(([n]) => n + ': aggregatedPostMetrics(input: $' + n + ') { metrics { type value } metricsUpdatedAt }').join(' ') + ' }', Object.fromEntries(all))
  }
  const [day, all] = await Promise.all([ask([midnight(dayOf(1))], midnight(dayOf(0)) - 1), ask(FROM.map((ago) => midnight(dayOf(ago))), Date.now())])
  if (all.error) console.error('audience: total Buffer', all.error)
  return nets.map(([net]) => {
    if (!day.data) return { net, error: day.error }
    const get = (o: any, types: string[]): number | undefined => types.map((t) => o?.metrics?.find((m: any) => m.type === t)?.value).find((v) => typeof v === 'number')
    const d = day.data[net + '0'], at = Date.parse(all.data?.[net + '0']?.metricsUpdatedAt || ''), n = Object.fromEntries(FROM.map((ago, i) => [dayOf(ago), get(all.data?.[net + i], ['views', 'impressions'])]).filter(([, v]) => v !== undefined))
    return { net, posts: get(d, ['postCount']) || 0, views: get(d, ['views', 'impressions']) || 0, own: true, ...(at ? { total: { ...closed(at), n } } : {}) }
  })
}
async function telegram(token: string): Promise<Stat | null> {
  const n = await tg(token, 'getChatMemberCount', { chat_id: COOP_CHAT_ID })
  return typeof n === 'number' ? { net: 'telegram', followers: n } : null
}

// Les compteurs des derniers jours. null : base injoignable.
export async function days(): Promise<Days | null> {
  const res = await db('audience?day=gte.' + dayOf(3) + '&select=day,what,n')
  if (!res) return null
  const out: Days = {}
  for (const r of await res.json()) (out[r.day] ||= {})[r.what] = Number(r.n)
  return out
}
// Note abonnes (le dernier releve du jour l'emporte) et totaux de vues (le plus proche de minuit l'emporte).
async function keep(stats: Stat[], kept: Days): Promise<void> {
  const best = ({ net, total: t }: Stat) => t && !(kept[t.day]?.['ecart:' + net] < t.gap) ? [{ day: t.day, what: 'ecart:' + net, n: t.gap }, ...Object.entries(t.n).map(([from, n]) => ({ day: t.day, what: 'total:' + net + ':' + from, n: Math.round(n) }))] : []
  const rows = stats.flatMap((s) => [...(typeof s.followers === 'number' ? [{ day: dayOf(0), what: 'abonnes:' + s.net, n: s.followers }] : []), ...best(s)])
  if (rows.length) await db('audience?on_conflict=day,what', { method: 'POST', body: JSON.stringify(rows) }, 'resolution=merge-duplicates,return=minimal')
}
// Tout ce que les reseaux disent de la veille ; ce releve est garde pour les ecarts des jours suivants.
export async function readNets(token: string): Promise<Stat[]> {
  const safe = <T>(p: Promise<T>, none: T) => p.catch((e) => { console.error('audience', String(e).slice(0, 200)); return none })
  const [t, th, bu, fb, ig] = await Promise.all([safe(telegram(token), null), safe(threads(), null), safe(buffer(), []), safe(facebook(), null), safe(insta(), null)])
  const by = (n: Net) => bu.find((s) => s.net === n) || null, stats = [t, th, by('x'), fb, ig, by('tiktok'), by('youtube')].filter((s): s is Stat => !!s)
  await keep(stats, await days() || {})
  return stats
}
// Vues gagnees et nouveaux abonnes de la veille, d'apres les releves gardes.
export function compare(s: Stat, kept: Days): Stat & { gain?: number } {
  const last = kept[dayOf(1)] || {}, before = kept[dayOf(2)] || {}, fans = 'abonnes:' + s.net, total = Object.keys(last).filter((k) => k.startsWith('total:' + s.net + ':') && before[k] !== undefined).sort().at(-1)
  const seen = total ? { views: Math.max(0, last[total] - before[total]), own: false } : {}
  return { ...s, ...seen, ...(last[fans] !== undefined && before[fans] !== undefined ? { gain: last[fans] - before[fans] } : {}) }
}
