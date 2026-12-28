// ================================================================
//  site-feed — fil d'actu public du site web. Lecture seule.
//
//  GET [?after=<date ISO>] -> { items: [{ id, rubrique, le, lien, fr, en }] }
//  Les 7 derniers jours (duree de daily_news_log), du plus recent au
//  plus ancien ; avec after : seulement ce qui est plus recent.
//
//  Les tables restent fermees au public. Ne sort d'ici que :
//    * ce qui a ete poste dans The Chicken Coop (jamais le Golden Rooster) ;
//    * les rubriques de RUBRIQUES : tout autre slot (hot, hot_wings, post,
//      brouillons, idees...) est ignore, y compris ceux ajoutes plus tard.
//  La rubrique vient de daily_news_log, le texte de news_i18n. Le journal
//  est ecrit juste apres l'envoi Telegram : on les rapproche par l'heure.
// ================================================================
import { COOP_CHAT_ID, db, MEMORY_DAYS } from '../_shared/publish.ts'
import { TOPICS } from '../_shared/topics.ts'

const RUBRIQUES: Record<string, { slots: string[]; threadId: number }> = {
  world: { slots: ['wr_morning', 'wr_eco', 'wr_midday', 'wr_tech', 'wr_evening', 'wr_demand'], threadId: 1489 },
  french: { slots: ['fr_morning', 'fr_eu', 'fr_evening', 'fr_demand', 'people'], threadId: 2290 },
  f1: { slots: ['racing_f1_news'], threadId: 1631 },
  motogp: { slots: ['racing_gp_news'], threadId: 2259 },
  crypto: { slots: ['morning', 'midday', 'evening'], threadId: 1490 },
}
const SLOT = new Map(Object.entries(RUBRIQUES).flatMap(([name, r]) => r.slots.map((s) => [s, name] as const)))
const LINK = new Map(TOPICS.filter((t) => !t.adult && !t.chatId).map((t) => [t.threadId, t.link]))

interface Item { id: number; rubrique: string; le: string; lien: string; fr: string; en: string }
const GAP_MS = 20000      // ecart maximal entre l'envoi et le journal (moins d'une seconde en pratique)
const CACHE_MS = 60000    // une seule lecture de la base par minute, quel que soit le nombre de visiteurs
let cache: { at: number; items: Item[] } | null = null

async function load(): Promise<Item[] | null> {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.items
  const since = encodeURIComponent(new Date(Date.now() - MEMORY_DAYS * 86400000).toISOString())
  const [logRes, textRes] = await Promise.all([
    db('daily_news_log?created_at=gte.' + since + '&slot=in.(' + [...SLOT.keys()].join(',') + ')&select=slot,created_at&order=created_at.desc'),
    db('news_i18n?chat_id=eq.' + COOP_CHAT_ID + '&html=is.true&created_at=gte.' + since + '&select=message_id,en,fr,created_at&order=created_at.desc'),
  ])
  if (!logRes || !textRes) return cache?.items ?? null
  const log: { slot: string; created_at: string }[] = await logRes.json()
  const texts: { message_id: number; en: string; fr: string; created_at: string }[] = await textRes.json()
  const items: Item[] = [], seen = new Set<number>()
  for (const l of log) {
    const rubrique = SLOT.get(l.slot), at = Date.parse(l.created_at)
    if (!rubrique) continue
    // texts est trie du plus recent au plus ancien : le premier avant le journal est le bon.
    const t = texts.find((x) => Date.parse(x.created_at) <= at)
    if (!t || at - Date.parse(t.created_at) > GAP_MS || seen.has(t.message_id)) continue
    seen.add(t.message_id)
    items.push({ id: t.message_id, rubrique, le: t.created_at, lien: (LINK.get(RUBRIQUES[rubrique].threadId) || '') + t.message_id, fr: t.fr, en: t.en })
  }
  cache = { at: Date.now(), items }
  return items
}

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, Authorization, apikey' }
Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'GET') return Response.json({ error: 'method' }, { status: 405, headers: CORS })
  const items = await load()
  if (!items) return Response.json({ error: 'unavailable' }, { status: 503, headers: CORS })
  const after = Date.parse(new URL(req.url).searchParams.get('after') || '')
  return Response.json({ items: after ? items.filter((i) => Date.parse(i.le) > after) : items },
    { headers: { ...CORS, 'Cache-Control': 'public, max-age=60' } })
})
