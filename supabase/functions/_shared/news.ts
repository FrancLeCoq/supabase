// ================================================================
//  _shared/news.ts — une actu fiable : recherche, redaction, controle.
//  Un sujet deja publie ou perime est ecarte, et on en cherche un autre.
// ================================================================
import { isNone, type NewsItem, type SearchMode, webSearch, writeNews } from './ai.ts'
import { checkSources, keywords, overlap, type Picture } from './article-image.ts'

const NL = String.fromCharCode(10)
// Meme histoire si l'essentiel des mots forts des deux titres coincide.
export function sameStory(a: string, b: string): boolean {
  const ka = keywords(a), kb = keywords(b), min = Math.min(ka.size, kb.size)
  return min >= 3 && overlap(ka, kb) / min >= 0.6
}
export interface Story { ok: boolean; reason: string; facts: string; en: string; fr: string; item: NewsItem; logText: string; picture: Picture | null; trace: string[] }
export async function findStory(o: { mode: SearchMode; topic: string; covered: string[]; prompt: (covered: string[]) => string; extra?: string[] }): Promise<Story> {
  const trace: string[] = [], rejected: string[] = [], t0 = Date.now()
  const fail = (reason: string): Story => ({ ok: false, reason, facts: '', en: '', fr: '', item: { theme: '', head: '', summary: '' }, logText: '', picture: null, trace })
  for (let attempt = 0; attempt < 3 && Date.now() - t0 < 50000; attempt++) {
    const ban = rejected.length ? NL + 'REJECTED — outdated or already covered, do NOT return these:' + NL + rejected.map((r) => '- ' + r).join(NL) : ''
    const left = () => 110000 - (Date.now() - t0)
    const found = await webSearch(o.prompt(o.covered) + ban, o.mode, 0.3, undefined, left() - 15000)
    if (isNone(found.text)) { trace.push(...found.trace, found.text ? 'reponse NONE' : 'aucune reponse'); if (found.text) continue; return fail('recherche: modeles indisponibles') }
    const news = await writeNews(o.topic, found.text, o.extra)
    if (!news) { trace.push(...found.trace); return fail('redaction: structure vide') }
    const { theme, head } = news.item
    if (o.covered.some((c) => sameStory(c, head))) { trace.push(...found.trace, 'DEJA PUBLIE: ' + head); rejected.push(head); continue }
    const { outdated, picture } = await checkSources(found, news, left())
    trace.push(...found.trace)
    if (outdated) { trace.push('PERIME: ' + head); rejected.push(head); continue }
    return { ok: true, reason: '', facts: found.text, en: news.en, fr: news.fr, item: news.item, logText: (theme ? theme + ' — ' : '') + head, picture, trace }
  }
  return fail('aucune actu recente et inedite')
}
