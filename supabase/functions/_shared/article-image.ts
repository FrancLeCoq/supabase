// ================================================================
//  _shared/article-image.ts — photo de l'article cite.
//
//  Google renvoie les pages utilisees pour la recherche. On ouvre ces
//  pages, on lit leur image de partage (og:image) et on garde celle de la
//  page dont le titre colle le mieux a l'actu redigee.
//  RIEN n'est stocke : l'image reste en memoire puis part vers Telegram.
// ================================================================
import { type SearchResult, type Source, stripTags, tfetch, webSearch } from './ai.ts'

export interface Picture { url: string; bytes: Uint8Array; mime: string; page: string }

const UA = 'Mozilla/5.0 (compatible; FrancisNewsBot/1.0; link preview)'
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
interface Candidate { page: string; title: string; image: string; score: number }
async function inspect(src: Source, wanted: Set<string>, trace: string[]): Promise<Candidate | null> {
  const no = (why: string) => { trace.push('image ' + src.title + ': ' + why); return null }
  try {
    const res = await tfetch(src.uri, { headers: { 'User-Agent': UA, Accept: 'text/html' }, redirect: 'follow' }, 9000)
    if (!res.ok) { await res.body?.cancel(); return no('HTTP ' + res.status) }
    const html = await readHead(res)
    const meta = metaTags(html)
    const raw = meta['og:image:secure_url'] || meta['og:image'] || meta['twitter:image'] || meta['twitter:image:src'] || jsonLdImage(html)
    if (!raw) return no('pas de photo')
    const image = new URL(raw, res.url).href
    if (!image.startsWith('https://') || GENERIC.test(image.split('?')[0]) || /\.svg(\?|$)/i.test(image)) return no('logo ' + image.slice(-60))
    const w = Number(meta['og:image:width'] || 0)
    if (w && w < 400) return no('trop petite')
    const title = meta['og:title'] || decode((html.match(/<title[^>]*>([^<]*)/i) || [])[1] || '')
    const score = overlap(keywords(title + ' ' + (meta['og:description'] || '')), wanted)
    trace.push('image ' + src.title + ': score ' + score)
    return { page: res.url, title, image, score }
  } catch (e) { return no(String(e).slice(0, 60)) }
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
// text = accroche + explication (EN + FR). null si aucune photo pertinente :
// mieux vaut un post sans image qu'une image hors sujet.
export async function findArticleImage(sources: Source[], text: string, trace: string[] = []): Promise<Picture | null> {
  const wanted = keywords(text)
  const seen = new Set<string>()
  const list = sources.filter((s) => s.uri.startsWith('https://') && !seen.has(s.uri) && seen.add(s.uri)).slice(0, 8)
  if (!list.length) trace.push('image: aucune source renvoyee')
  const found = (await Promise.all(list.map((s) => inspect(s, wanted, trace)))).filter((c): c is Candidate => !!c && c.score >= 3)
  found.sort((a, b) => b.score - a.score)
  for (const c of found.slice(0, 4)) { const pic = await download(c); if (pic) return pic }
  return null
}

// Photo pour une actu redigee : d'abord les sources de la recherche, sinon une
// seconde recherche dediee aux articles qui parlent du meme sujet.
export async function pictureFor(found: SearchResult, news: { en: string; fr: string; item: { head: string; summary: string } }): Promise<Picture | null> {
  const text = stripTags(news.en + ' ' + news.fr)
  const first = await findArticleImage(found.sources, text, found.trace)
  if (first) return first
  const more = await webSearch('Use Google Search to find 5 different news media articles (press websites, not videos or social networks) reporting this exact story, and summarise each in one line: ' + news.item.head + ' ' + news.item.summary, 'scheduled', 0.2)
  found.trace.push(...more.trace)
  return await findArticleImage(more.sources, text, found.trace)
}
