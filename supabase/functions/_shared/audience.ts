// ================================================================
//  _shared/audience.ts — ce que chaque plateforme sait dire de l'audience.
// ================================================================
import { xAccount } from './buffer.ts'
import { API as FACEBOOK, facebookPage } from './facebook.ts'
import { instagram } from './instagram.ts'
import { COOP_CHAT_ID, tg } from './publish.ts'
import { meta } from './social.ts'
import { API as THREADS, account } from './threads.ts'
import { gql } from './buffer.ts'
import { TOPICS } from './topics.ts'

// Essai (x-cron-secret) : les reponses brutes, sans jamais les adresses de pagination, qui portent le jeton.
export async function probe(token: string): Promise<unknown> {
  const day = (n: number) => { const d = new Date(Date.now() - n * 86400000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' }); return Math.floor(Date.parse(d + 'T00:00:00+01:00') / 1000) }
  const since = String(day(1)), until = String(day(0)), out: Record<string, unknown> = {}
  const ask = async (name: string, url: string, params: Record<string, string>) => {
    const r = await meta(url, params)
    out[name] = r.error || (Array.isArray(r.data?.data) ? r.data.data.map((d: any) => ({ ...d, description: undefined, title: undefined, id: undefined })) : (({ paging: _p, ...rest }) => rest)(r.data || {}))
  }
  const [t, f, i, x] = await Promise.all([account(), facebookPage(), instagram(), xAccount()]), jobs: Promise<void>[] = []
  if (t) {
    const url = THREADS + 'v1.0/' + t.id + '/threads_insights', a = { access_token: t.token }
    jobs.push(ask('th views', url, { metric: 'views', ...a }), ask('th views hier', url, { metric: 'views', since, until, ...a }), ask('th abonnes', url, { metric: 'followers_count', ...a }), ask('th reste', url, { metric: 'likes,replies,reposts,quotes,clicks', since, until, ...a }))
  }
  if (f) {
    const a = { access_token: f.token }
    jobs.push(ask('fb page', FACEBOOK + f.id, { fields: 'followers_count,fan_count', ...a }))
    for (const m of ['page_media_view', 'page_total_media_view_unique', 'page_views_total', 'page_daily_follows_unique']) jobs.push(ask('fb ' + m, FACEBOOK + f.id + '/insights', { metric: m, period: 'day', since, until, ...a }))
  }
  if (i) {
    const a = { access_token: i.token }
    jobs.push(ask('ig compte', FACEBOOK + i.id, { fields: 'followers_count,media_count', ...a }), ask('ig media', FACEBOOK + i.id + '/media', { fields: 'timestamp,view_count,media_product_type', limit: '4', ...a }))
    for (const m of ['views', 'reach', 'profile_views']) jobs.push(ask('ig ' + m, FACEBOOK + i.id + '/insights', { metric: m, period: 'day', metric_type: 'total_value', since, until, ...a }))
  }
  if (x) {
    const nets = Object.entries({ x: x.id, ig: x.ig?.id, tt: x.tt?.id, yt: x.yt?.id }).filter(([, id]) => id) as [string, string][]
    const buffer = async (name: string, query: string, variables: unknown = {}) => { const r = await gql(x.token, query, variables); out[name] = r.error || r.data }
    for (const [n, id] of nets) for (const [name, from] of [['hier', day(1)], ['7 jours', day(7)]] as const) jobs.push(buffer('buffer ' + n + ' ' + name, 'query($i: AggregatedPostMetricsInput!) { aggregatedPostMetrics(input: $i) { metrics { type value } metricsUpdatedAt } }',
      { i: { organizationId: x.org, channelIds: [id], startDateTime: new Date(from * 1000).toISOString(), endDateTime: new Date(day(0) * 1000 - 1).toISOString() } }))
    jobs.push(buffer('buffer schema', '{ q: __type(name: "Query") { fields { name args { name type { name ofType { name } } } } } c: __type(name: "Channel") { fields { name } } a: __type(name: "AggregatedPostMetrics") { fields { name } } }'))
  }
  for (const [name, chat] of [['coop', COOP_CHAT_ID], ['golden', TOPICS.find((t) => t.chatId)!.chatId!]] as const) jobs.push(tg(token, 'getChatMemberCount', { chat_id: chat }).then((n) => { out['tg ' + name] = n }))
  await Promise.all(jobs)
  return out
}
