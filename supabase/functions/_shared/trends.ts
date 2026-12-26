// ================================================================
//  _shared/trends.ts — ce qui fait parler sur X en France.
//    franceTrends : classement du moment (trends24.in, repli getdaytrends.com).
//    bigPosts     : posts X de moins de 12 h cites par la presse francaise (flux des
//                   journaux, et recherche Google des articles qui parlent d'un post).
//    funPosts     : posts X des dernieres 36 h cites par les pages « insolite », humour et videos virales.
//  X ne donne pas gratuitement ses classements par « j'aime » : les posts que les
//  redactions reprennent sont le meilleur indice accessible. Leur age se lit dans
//  leur numero, et leur texte vient du service officiel d'integration de X.
// ================================================================
import { tfetch, webSearch } from './ai.ts'

const UA = { 'User-Agent': 'Mozilla/5.0 (compatible; NewsImageBot/1.0; link preview)' }
export const decode = (s: string) => s.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&#(x?)([0-9a-f]+);/gi, (_, x, n) => String.fromCodePoint(parseInt(n, x ? 16 : 10) || 32))
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&nbsp;/g, ' ').replace(/&mdash;/g, '—').replace(/&amp;/g, '&').trim()
// Lecture plafonnee : un flux de 17 Mo (vu le 26/12/2026) ferait tomber toute la fonction, faute de memoire.
const MAX_PAGE = 3e6
export async function readText(res: Response, max = MAX_PAGE): Promise<string> {
  const reader = res.body?.getReader(), decoder = new TextDecoder(), parts: string[] = []
  for (let size = 0; reader && size < max;) {
    const { done, value } = await reader.read()
    if (done) return parts.join('') + decoder.decode()
    size += value.byteLength; parts.push(decoder.decode(value, { stream: true }))
  }
  await reader?.cancel().catch(() => {})
  return parts.join('')
}
// Copie independante : un extrait garde sinon toute la page d'origine en memoire.
const own = (s: string) => (' ' + s).slice(1)
export async function open(url: string, ms = 10000): Promise<{ html: string; url: string }> {
  try {
    const res = await tfetch(url, { headers: UA, redirect: 'follow' }, ms)
    if (res.ok) return { html: await readText(res), url: res.url || url }
    await res.body?.cancel()
  } catch { /* source muette */ }
  return { html: '', url }
}
const page = async (url: string, ms?: number) => (await open(url, ms)).html

// -- Classement ------------------------------------------------
export interface Trend { name: string; count: number }
export const xSearch = (q: string, top = false) => 'https://x.com/search?q=' + encodeURIComponent(q) + (top ? '&f=top' : '')
export function parseTrends24(html: string): Trend[] {
  const start = html.search(/<ol\b[^>]*trend-card__list/)   // 1re liste = heure en cours
  if (start < 0) return []
  const list = html.slice(start, html.indexOf('</ol>', start))
  return [...list.matchAll(/class=["']?trend-link["']?>([^<]+)<\/a>(?:<span[^>]*data-count=["']?(\d*))?/g)].map((m) => ({ name: decode(m[1]), count: Number(m[2]) || 0 }))
}
export function parseDayTrends(html: string): Trend[] {
  const size = (s = '') => Math.round(parseFloat(s) * (/M/.test(s) ? 1e6 : /K/.test(s) ? 1e3 : 1)) || 0
  const body = html.slice(Math.max(0, html.indexOf('id="trends"')))
  return [...body.matchAll(/href="\/france\/trend\/[^"]*">([^<]+)<\/a>(?:<div class="desc"><span[^>]*>([\d.]+[KM]?))?/g)].map((m) => ({ name: decode(m[1]), count: size(m[2]) }))
}
export async function franceTrends(): Promise<{ list: Trend[]; site: string }> {
  for (const [site, parse] of [['https://trends24.in/france/', parseTrends24], ['https://getdaytrends.com/france/', parseDayTrends]] as const) {
    const seen = new Set<string>()
    const list = parse(await page(site)).filter((t) => t.name && !seen.has(t.name.toLowerCase()) && seen.add(t.name.toLowerCase()))
    if (list.length >= 5) return { list, site }
    console.warn('tendances: rien de lisible sur', site)
  }
  return { list: [], site: '' }
}
// 813353 -> "813 k", 3958767 -> "4 M"
export const short = (n: number) => n >= 1e6 ? (n / 1e6).toFixed(1).replace(/\.0$/, '').replace('.', ',') + ' M' : n >= 1000 ? Math.round(n / 1000) + ' k' : String(n)

// -- Gros posts ------------------------------------------------
const FEEDS = ['https://www.bfmtv.com/rss/news-24-7/', 'https://www.bfmtv.com/rss/people/', 'https://rmcsport.bfmtv.com/rss/fil-sport/', 'https://www.20minutes.fr/feeds/rss-une.xml',
  'https://www.lefigaro.fr/rss/figaro_actualites.xml', 'https://www.huffingtonpost.fr/rss/all_headline.xml', 'https://feeds.leparisien.fr/leparisien/rss', 'https://www.cnews.fr/rss.xml',
  'https://www.francetvinfo.fr/titres.rss', 'https://www.ouest-france.fr/rss/une', 'https://www.tf1info.fr/feeds/rss-une.xml', 'https://www.sudouest.fr/rss.xml', 'https://www.ladepeche.fr/rss.xml',
  'https://www.europe1.fr/rss.xml', 'https://www.lemonde.fr/rss/une.xml', 'https://www.liberation.fr/arc/outboundfeeds/rss-all/?outputType=xml', 'https://www.footmercato.net/flux-rss', 'https://www.jeuxvideo.com/rss/rss.xml']
const HOUR = 3600000, HOURS = 12, MAX_PAGES = 140
// Numero de post X -> date (ms).
export const postTime = (id: string) => Number(BigInt(id) >> 22n) + 1288834974657
// media : le post contient une photo ou une video. about : resume de l'article qui le cite.
export interface Post { id: string; url: string; author: string; text: string; at: number; press: string[]; titles: string[]; media: boolean; about: string }
// desc : resume du flux.
export interface Article { url: string; title: string; at: number; desc: string }
export function parseFeed(xml: string): Article[] {
  const field = (it: string, k: string) => own(decode((it.match(new RegExp('<' + k + '\\b[^>]*>([\\s\\S]*?)</' + k + '>'))?.[1] || '').replace(/<!\[CDATA\[|\]\]>/g, '')))
  return xml.split(/<(?:item|entry)\b/).slice(1).map((it) => ({
    url: field(it, 'link') || own(decode(it.match(/<link\b[^>]*href=["']([^"']+)/)?.[1] || '')), title: field(it, 'title'), at: Date.parse(field(it, 'pubDate') || field(it, 'dc:date') || field(it, 'published') || field(it, 'updated')) || 0,
    desc: decode(field(it, 'description') || field(it, 'summary')).replace(/\s+/g, ' ').slice(0, 600),
  })).filter((a) => /^https:/.test(a.url))
}
export const host = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, '') } catch { return u } }
// Execute les taches par vagues, sans depasser l'heure limite.
async function pool<T>(items: T[], width: number, end: number, run: (t: T) => Promise<void>): Promise<void> {
  let i = 0
  await Promise.all(Array.from({ length: width }, async () => { while (i < items.length && Date.now() < end) await run(items[i++]) }))
}
// Numeros des posts X integres ou cites dans une page.
export const postIds = (html: string) => new Set([...html.matchAll(/(?:twitter|x)\.com(?:\\?\/)(?:i\\?\/web|[A-Za-z0-9_]{1,15})(?:\\?\/)status(?:es)?(?:\\?\/)(\d{17,20})|tweet[-_]?id\\?["']?\s*[:=]\s*\\?["']?(\d{17,20})/gi)].map((m) => own(m[1] || m[2])))
const SEARCH = 'Use Google Search to find 8 different French press articles published in the LAST 12 HOURS about a post on X (Twitter) that people in France are reacting to: announcement, controversy, tribute, clash, joke or viral post by a public figure, athlete, club, brand or anonymous user. Run several queries in French ("sur X", "tweet", "a réagi sur X", "message publié sur X", "polémique tweet"). For each article give the title, the outlet and who wrote the post.'
// Lit les articles de ces flux (et ceux trouves par Google) et releve les posts X recents qu'ils citent.
interface Cited { press: Set<string>; titles: string[]; about: string }
async function cited(o: { feeds: string[]; hours: number; pages: number; talk: RegExp; search: Promise<{ sources: { uri: string }[] } | null>; label: string }): Promise<{ found: Map<string, Cited>; articles: number }> {
  const now = Date.now(), since = now - o.hours * HOUR
  const feeds = await Promise.all(o.feeds.map(async (f) => parseFeed(await page(f, 8000)).filter((a) => !a.at || a.at > since).sort((a, b) => b.at - a.at)))
  // Un article de chaque journal a tour de role ; d'abord ceux dont le titre parle d'un post.
  const talk = (a: Article) => o.talk.test(a.title) ? 1 : 0
  const seen = new Set<string>(), queue: Article[] = []
  feeds.forEach((f) => f.sort((a, b) => talk(b) - talk(a)))
  for (let i = 0; i < Math.max(0, ...feeds.map((f) => f.length)) && queue.length < o.pages; i++) for (const f of feeds) if (f[i] && !seen.has(f[i].url)) { seen.add(f[i].url); queue.push(f[i]) }
  const found = new Map<string, Cited>(), stats: Record<string, string> = {}, tally: Record<string, number[]> = {}
  let articles = 0
  const read = async (a: Article) => {
    const { html, url } = await open(a.url, 8000)
    if (!html) return
    articles++
    const site = host(url), t = tally[site] ||= [0, 0, 0]   // pages lues, avec un post, posts recents
    const ids = postIds(url + ' ' + html)
    t[0]++; if (ids.size) t[1]++
    for (const id of ids) {
      const at = postTime(id)
      if (at < since || at > now) continue
      const f = found.get(id) || { press: new Set<string>(), titles: [], about: '' }
      if (!f.press.size) t[2]++
      f.press.add(site); f.titles.push(a.title || own(decode(html.match(/<title[^>]*>([^<]+)/)?.[1] || ''))); f.about ||= a.desc; found.set(id, f)
    }
  }
  await Promise.all([pool(queue.slice(0, o.pages), 16, now + 60000, read),
    o.search.then((r) => pool((r?.sources || []).slice(0, 15).map((s) => ({ url: s.uri, title: '', at: 0, desc: '' })), 8, now + 70000, read))])
  for (const [s, t] of Object.entries(tally)) stats[s] = t.join('/')
  console.log(o.label + ':', articles, 'pages,', JSON.stringify(stats))
  return { found, articles }
}
// Texte et auteur d'un post, par le service officiel d'integration de X. null : efface, ou compte ferme.
async function embed(id: string, f: Cited): Promise<Post | null> {
  try {
    const res = await tfetch('https://publish.x.com/oembed?omit_script=1&dnt=1&lang=fr&url=' + encodeURIComponent('https://x.com/i/status/' + id), { headers: UA }, 8000)
    if (!res.ok) { await res.body?.cancel(); return null }
    const d = await res.json(), html = String(d.html || '')
    const text = decode(html.match(/<p\b[^>]*>([\s\S]*?)<\/p>/)?.[1] || ''), handle = String(d.author_url || '').split('/').pop() || ''
    return text ? { id, url: String(d.url || 'https://x.com/i/status/' + id).replace('twitter.com', 'x.com'), author: decode(String(d.author_name || handle)) + (handle ? ' (@' + handle + ')' : ''), text: text.replace(/\s*(?:https:\/\/t\.co|pic\.(?:twitter|x)\.com)\/\w+/g, '').trim(), at: postTime(id), press: [...f.press], titles: f.titles.slice(0, 2), media: /pic\.(?:twitter|x)\.com\/\w/.test(html), about: f.about } : null
  } catch { return null }
}
const newer = (a: string, b: string) => Number(BigInt(b) - BigInt(a))
// Moins de 3 posts sur 12 h (nuit, jour ferie) : on montre ceux des 24 dernieres heures (wide).
export async function bigPosts(google = true): Promise<{ posts: Post[]; articles: number; wide: boolean }> {
  const search = google ? webSearch(SEARCH, 'demand', 0.2, 45000, true).catch(() => null) : Promise.resolve(null)
  const { found, articles } = await cited({ feeds: FEEDS, hours: 24, pages: MAX_PAGES, search, label: 'gros posts',
    talk: /\b(tweets?|twitter|sur x|post(e|é|s)?|r[ée]agi\w*|r[ée]pon\w*|message|hommages?|clash\w*|tacle\w*|pol[ée]mique|buzz|viral\w*|annonce)\b/i })
  const fresh = [...found].filter(([id]) => postTime(id) > Date.now() - HOURS * HOUR), wide = fresh.length < 3 && found.size > fresh.length
  const top = (wide ? [...found] : fresh).sort((a, b) => b[1].press.size - a[1].press.size || newer(a[0], b[0])).slice(0, 20)
  const posts = await Promise.all(top.map(([id, f]) => embed(id, f)))
  return { posts: posts.filter((p): p is Post => !!p && !!p.text), articles, wide }
}

// -- Posts droles ou decales -----------------------------------
//  Pages verifiees le 26/12/2026 : lisibles par un robot, et citant des posts X recents.
const FUN = ['https://www.sudouest.fr/insolite/rss.xml', 'https://www.ladepeche.fr/insolite/rss.xml', 'https://www.7sur7.be/insolite/rss.xml', 'https://www.20minutes.fr/feeds/rss-insolite.xml',
  'https://www.lindependant.fr/insolite/rss.xml', 'https://www.cnews.fr/rss/categorie/insolite', 'https://www.sportbible.com/index.rss', 'https://www.ladbible.com/index.rss', 'https://brobible.com/feed/',
  'https://www.hindustantimes.com/feeds/rss/trending/rssfeed.xml', 'https://indianexpress.com/section/trending/feed/', 'https://www.dexerto.com/feed/', 'https://www.neatorama.com/feed',
  'https://www.bfmtv.com/rss/people/', 'https://rmcsport.bfmtv.com/rss/fil-sport/', 'https://www.20minutes.fr/feeds/rss-une.xml', 'https://www.huffingtonpost.fr/rss/all_headline.xml', 'https://www.footmercato.net/flux-rss']
const FUN_WORD = /insolite|dr[oô]le|hilar|viral|vid[ée]o|buzz|moqu|d[ée]tourn|blague|humour|internaute|parodi|surpren|incroyable|improbable|absurde|f[ou]n+y|laugh|joke|prank|meme|footage|watch|clip|bizarre|weird|caught|fans?\b|chat\b|chien|cat\b|dog\b/i
const FUN_SEARCH = 'Use Google Search to find 8 different press articles, in French or in English, published in the LAST 24 HOURS about a FUNNY, absurd or surprising post or video that is going viral on X (Twitter): everyday fail, clever animal, improbable scene, joke by a brand or a club, hilarious answer. No politics, no tragedy, no crime. Run several queries ("vidéo virale insolite", "la vidéo amuse les internautes", "hilarious video viral on X"). For each article give the title, the outlet and what is funny.'
// skip : posts deja proposes.
export async function funPosts(skip: Set<string>, google = true): Promise<{ posts: Post[]; articles: number }> {
  const search = google ? webSearch(FUN_SEARCH, 'demand', 0.2, 45000, true).catch(() => null) : Promise.resolve(null)
  const { found, articles } = await cited({ feeds: FUN, hours: 36, pages: 110, talk: FUN_WORD, search, label: 'posts fun' })
  const mark = (f: Cited) => (FUN_WORD.test(f.titles.join(' ')) ? 2 : 0) + Math.min(2, f.press.size - 1)
  const top = [...found].filter(([id]) => !skip.has(id)).sort((a, b) => mark(b[1]) - mark(a[1]) || newer(a[0], b[0])).slice(0, 36)
  const posts = await Promise.all(top.map(([id, f]) => embed(id, f)))
  return { posts: posts.filter((p): p is Post => !!p), articles }
}
