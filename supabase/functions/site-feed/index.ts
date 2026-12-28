// ================================================================
//  site-feed — fil d'actu public du site web. Lecture seule.
//
//  GET [?after=<date ISO>] -> { items: [{ id, rubrique, le, lien, fr, en, media }] }
//  GET ?hot=1 -> les textes de Hot Wings seulement, sans photo : le site les
//  demande apres confirmation des 18 ans, et les range a part.
//  Les 48 dernieres heures, du plus recent au plus ancien ; avec after :
//  seulement ce qui est plus recent. La suite se lit sur Telegram.
//  media : true si le message a (ou peut avoir) une photo ou une video. Rien
//  n'est stocke : le site affiche le message de Telegram lui-meme.
//
//  Les tables restent fermees au public. Ne sort d'ici que :
//    * ce qui a ete poste dans The Chicken Coop (jamais le Golden Rooster) ;
//    * les rubriques de RUBRIQUES. Les slots d'ADULTES servent a reconnaitre
//      leurs messages pour les ecarter ; tout autre slot est ignore, y compris
//      ceux ajoutes plus tard.
//  La rubrique vient de daily_news_log, le texte de news_i18n. Le journal
//  est ecrit juste apres l'envoi Telegram : on les rapproche par l'heure.
// ================================================================
import { COOP_CHAT_ID, db } from '../_shared/publish.ts'
import { TOPICS } from '../_shared/topics.ts'

const HOURS = 48
const RUBRIQUES: Record<string, { slots: string[]; threadId: number }> = {
  world: { slots: ['wr_morning', 'wr_eco', 'wr_midday', 'wr_tech', 'wr_evening', 'wr_demand'], threadId: 1489 },
  french: { slots: ['fr_morning', 'fr_eu', 'fr_evening', 'fr_demand', 'people'], threadId: 2290 },
  f1: { slots: ['racing_f1_news'], threadId: 1631 },
  motogp: { slots: ['racing_gp_news'], threadId: 2259 },
  crypto: { slots: ['morning', 'midday', 'evening'], threadId: 1490 },
  francis: { slots: ['post', 'x_post'], threadId: -1 },   // posts du owner : sujet inconnu du journal, lien sans sujet
  hot: { slots: ['hot_wings'], threadId: 1488 },
}
const ADULTES = ['hot', 'post_hot']
const SLOT = new Map(Object.entries(RUBRIQUES).flatMap(([name, r]) => r.slots.map((s) => [s, name] as const)))
const GROUP = 'https://t.me/LeCoqFrancis/'
const LINK = new Map(TOPICS.filter((t) => !t.chatId).map((t) => [t.threadId, t.link]))

interface Item { id: number; rubrique: string; le: string; lien: string; fr: string; en: string; media: boolean }
const GAP_MS = 20000      // ecart maximal entre l'envoi et le journal (moins d'une seconde en pratique)
const CACHE_MS = 60000    // une seule lecture de la base par minute, quel que soit le nombre de visiteurs
let cache: { at: number; items: Item[] } | null = null

async function load(): Promise<Item[] | null> {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.items
  const since = encodeURIComponent(new Date(Date.now() - HOURS * 3600000).toISOString())
  const [logRes, textRes] = await Promise.all([
    db('daily_news_log?created_at=gte.' + since + '&slot=in.(' + [...SLOT.keys(), ...ADULTES].join(',') + ')&select=slot,image_url,created_at&order=created_at.desc'),
    db('news_i18n?chat_id=eq.' + COOP_CHAT_ID + '&html=is.true&created_at=gte.' + since + '&select=message_id,en,fr,created_at&order=created_at.desc'),
  ])
  if (!logRes || !textRes) return cache?.items ?? null
  const log: { slot: string; image_url: string | null; created_at: string }[] = await logRes.json()
  const texts: { message_id: number; en: string; fr: string; created_at: string }[] = await textRes.json()
  const items: Item[] = [], seen = new Set<string>()
  for (const t of texts) {
    // Le premier journal ecrit apres ce message est le sien (log va du plus recent au plus ancien).
    const at = Date.parse(t.created_at), l = log.findLast((x) => Date.parse(x.created_at) >= at)
    const rubrique = l && Date.parse(l.created_at) - at <= GAP_MS ? SLOT.get(l.slot) : undefined
    if (!l || !rubrique || seen.has(t.fr)) continue
    seen.add(t.fr)   // un post envoye dans plusieurs sujets n'apparait qu'une fois
    items.push({ id: t.message_id, rubrique, le: t.created_at, lien: (LINK.get(RUBRIQUES[rubrique].threadId) || GROUP) + t.message_id, fr: t.fr, en: t.en,
      media: rubrique === 'francis' || (rubrique !== 'hot' && !!l.image_url) })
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
  const q = new URL(req.url).searchParams, hot = q.get('hot') === '1', after = Date.parse(q.get('after') || '')
  const chosen = items.filter((i) => (i.rubrique === 'hot') === hot && !(Date.parse(i.le) <= after))
  return Response.json({ items: chosen },
    { headers: { ...CORS, 'Cache-Control': 'public, max-age=60' } })
})
