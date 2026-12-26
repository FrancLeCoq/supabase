// ================================================================
//  _shared/article-image.ts — controle des sources d'une actu.
//
//  On ouvre les pages citees par la recherche pour en tirer :
//    1. la DATE reelle de publication : l'IA ressort parfois une vieille
//       histoire en la redatant, une actu perimee est donc rejetee ;
//    2. la PHOTO de partage (og:image) de l'article le plus proche du texte,
//       avec repli sur une photo de theme (theme-photo.ts).
//  RIEN n'est stocke : l'image reste en memoire puis part vers Telegram.
// ================================================================
import { type SearchResult, type Source, stripTags, tfetch, webSearch } from './ai.ts'

import { chooseShot, type Only, type Picture, themePhoto } from './theme-photo.ts'
export type { Picture }

const UA = 'Mozilla/5.0 (compatible; NewsImageBot/1.0; link preview)'
const MAX_BYTES = 9 * 1024 * 1024          // limite Telegram : 10 Mo
const GENERIC = /(logo|favicon|placeholder|default[-_.]|fallback|sprite|avatar|blank\.|og[-_]?(image|default)\.(png|jpe?g))/i

// Lit la page jusqu'a </head> (600 Ko max) : inutile de tout telecharger.
async function readHead(res: Response): Promise<string> {
  const reader = res.body?.getReader()
  if (!reader) return ''
  const dec = new TextDecoder(); let html = ''
  while (html.length < 600000) {
    const { done, value } = await reader.read()
    if (done) break
    html += dec.decode(value, { stream: true })
    if (html.includes('</head>')) break
  }
  try { await reader.cancel() } catch { /* deja ferme */ }
  return html
}
function decode(s: string): string {
  return s.replace(/&quot;/g, '"').replace(/&#0?39;|&apos;|&#x27;/gi, "'").replace(/&#x2F;/gi, '/').replace(/&amp;/g, '&')
}
export function metaTags(html: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const tag of html.match(/<meta\b[^>]*>/gi) || []) {
    const k = tag.match(/\b(?:property|name)\s*=\s*["']([^"']+)["']/i)
    const v = tag.match(/\bcontent\s*=\s*"([^"]*)"/i) || tag.match(/\bcontent\s*=\s*'([^']*)'/i)
    if (k && v && !(k[1].toLowerCase() in out)) out[k[1].toLowerCase()] = decode(v[1]).trim()
  }
  return out
}
// Mots significatifs (4 lettres et +, sans accents) pour comparer deux textes.
export function keywords(s: string): Set<string> {
  const flat = (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  return new Set((flat.match(/[a-z0-9]{4,}/g) || []).filter((w) => !/^\d+$/.test(w)))
}
export function overlap(a: Set<string>, b: Set<string>): number { let n = 0; for (const w of a) if (b.has(w)) n++; return n }

// Repli : image declaree dans les donnees structurees de l'article.
function jsonLdImage(html: string): string {
  const m = html.match(/"(?:image|thumbnailUrl)"\s*:\s*(?:\[\s*)?(?:\{[^{}]*?"url"\s*:\s*)?"(https:[^"]+)"/)
  return m ? m[1].replace(/\\\//g, '/') : ''
}
// Date de publication (ms), 0 si inconnue. Wikipedia : date de creation de la
// page, sans rapport avec l'actu -> ignoree.
export function publishedAt(html: string, meta: Record<string, string>, url: string): number {
  if (/wikipedia\.org/.test(url)) return 0
  const raw = meta['article:published_time'] || meta['og:article:published_time'] || meta['datepublished'] || meta['date'] || meta['parsely-pub-date'] || (html.match(/"datePublished"\s*:\s*"([^"]+)"/) || [])[1] || ''
  const t = Date.parse(raw)
  if (t) return t
  const u = url.match(/\/(20\d\d)[/-]?(0[1-9]|1[0-2])(?:[/-]?([0-2]\d|3[01]))?(?=[/_-])/)
  return u ? Date.UTC(Number(u[1]), Number(u[2]) - 1, u[3] ? Number(u[3]) : 28) : 0
}
interface Candidate { page: string; image: string; score: number; published: number }
async function inspect(src: Source, wanted: Set<string>, trace: string[]): Promise<Candidate | null> {
  try {
    const res = await tfetch(src.uri, { headers: { 'User-Agent': UA, Accept: 'text/html' }, redirect: 'follow' }, 9000)
    if (!res.ok) {
      // Page refusee aux robots : son adresse contient souvent le titre et la
      // date, assez pour confirmer que l'article existe.
      await res.body?.cancel()
      const score = overlap(keywords(decodeURIComponent(new URL(res.url).pathname)), wanted)
      trace.push(src.title + ': HTTP ' + res.status + ', score adresse ' + score)
      return { page: res.url, image: '', score, published: publishedAt('', {}, res.url) || src.at || 0 }
    }
    const html = await readHead(res)
    const meta = metaTags(html)
    const title = meta['og:title'] || decode((html.match(/<title[^>]*>([^<]*)/i) || [])[1] || '')
    const score = overlap(keywords(title + ' ' + (meta['og:description'] || meta['description'] || '')), wanted)
    const published = publishedAt(html, meta, res.url) || src.at || 0   // sans date sur la page : celle du flux
    const raw = meta['og:image:secure_url'] || meta['og:image'] || meta['twitter:image'] || meta['twitter:image:src'] || jsonLdImage(html)
    let image = raw ? new URL(raw, res.url).href : ''
    const w = Number(meta['og:image:width'] || 0)
    if (!image.startsWith('https://') || GENERIC.test(image.split('?')[0]) || /\.svg(\?|$)/i.test(image) || (w && w < 400)) image = ''
    trace.push(src.title + ': score ' + score + ', ' + (published ? new Date(published).toISOString().slice(0, 10) : 'sans date') + (image ? ', photo' : ''))
    return { page: res.url, image, score, published }
  } catch (e) { trace.push(src.title + ': ' + String(e).slice(0, 50)); return null }
}
async function download(c: Candidate): Promise<Picture | null> {
  try {
    const res = await tfetch(c.image, { headers: { 'User-Agent': UA, Accept: 'image/jpeg,image/png,image/webp', Referer: c.page } }, 12000)
    const mime = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase()
    if (!res.ok || !/^image\/(jpeg|jpg|png|webp)$/.test(mime) || Number(res.headers.get('content-length') || 0) > MAX_BYTES) { await res.body?.cancel(); return null }
    const bytes = new Uint8Array(await res.arrayBuffer())
    if (bytes.length < 12000 || bytes.length > MAX_BYTES) return null   // trop petit = logo / pixel
    return { url: c.image, bytes, mime, page: c.page }
  } catch { return null }
}
async function survey(sources: Source[], wanted: Set<string>, trace: string[]): Promise<Candidate[]> {
  const seen = new Set<string>()
  const list = sources.filter((s) => s.uri.startsWith('https://') && !seen.has(s.uri) && seen.add(s.uri)).slice(0, 12)
  const found = await Promise.all(list.map((s) => inspect(s, wanted, trace)))
  return found.filter((c): c is Candidate => !!c && c.score >= 3)   // 3 mots forts communs = meme sujet
}
export interface Check { outdated: boolean; verified: boolean; busy: boolean; picture: Picture | null }
// Controle une actu redigee puis choisit sa photo.
//   outdated = les articles dates qui en parlent le mieux ont plus de days jours ;
//   verified = au moins un article retrouve raconte bien cette actu ;
//   busy = verification impossible pour l'instant (recherche saturee).
export async function checkSources(found: SearchResult, news: { en: string; fr: string; item: { head: string; summary: string } }, leftMs = 60000, wantPhoto = true, needVerified = false, days = 5, only: Only = {}): Promise<Check> {
  const wanted = keywords(stripTags(news.en + ' ' + news.fr)), now = Date.now(), trace = found.trace
  const recent = (c: Candidate) => c.published > now - days * 86400000
  const story = news.item.head + '\n' + news.item.summary
  let pages = await survey(found.sources, wanted, trace)
  let busy = !pages.length
  const budget = Math.min(leftMs - 55000, 60000)   // garde de quoi choisir la photo ensuite
  if ((!pages.length || (wantPhoto && !pages.some((c) => c.image && recent(c)))) && budget > 25000) {
    // Sources insuffisantes : seconde recherche, dediee aux articles du sujet.
    const more = await webSearch('Use Google Search to find 5 different news media articles (press websites, not videos or social networks) reporting this exact story, and give the publication date of each: ' + story, 'demand', 0.2, budget, true)
    trace.push('2e recherche', ...more.trace)
    if (more.sources.length) busy = false
    pages = pages.concat(await survey(more.sources, wanted, trace))
  }
  const dated = pages.filter((c) => c.published), verified = pages.length > 0
  // Un article recent qui n'evoque le sujet qu'en passant ne rajeunit pas une vieille info.
  const best = Math.max(0, ...dated.map((c) => c.score))
  if (dated.length && !dated.some((c) => recent(c) && c.score >= best * 0.6)) return { outdated: true, verified, busy, picture: null }
  if (!wantPhoto || (needVerified && !verified)) return { outdated: false, verified, busy, picture: null }
  // Photos d'articles : le modele les regarde et ecarte logos et hors-sujet.
  const usable = pages.filter((c) => c.image && !only.skip?.includes(c.image) && (!c.published || recent(c))).sort((a, b) => b.score - a.score).slice(0, 3)
  const shots = (await Promise.all(usable.map(download))).filter((p): p is Picture => !!p && p.bytes.length < 5 * 1024 * 1024)
  if (shots.length) {
    const pick = await chooseShot(story, shots.map((p) => ({ bytes: p.bytes, mime: p.mime, note: 'picture of the press article ' + new URL(p.page).hostname })))
    if (pick === null || pick >= 0) { trace.push('photo article'); return { outdated: false, verified, busy, picture: shots[pick || 0] } }
    trace.push('photos article refusees')
  }
  return { outdated: false, verified, busy, picture: await themePhoto(story, trace, only) }
}
