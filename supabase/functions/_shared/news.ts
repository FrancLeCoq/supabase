// ================================================================
//  _shared/news.ts — une actu fiable : recherche, redaction, controle.
//  Un sujet deja publie ou perime est ecarte, et on en cherche un autre.
// ================================================================
import { isNone, type NewsItem, type SearchMode, type SearchResult, tfetch, webSearch, writeNews } from './ai.ts'
import { checkSources, keywords, overlap, type Picture } from './article-image.ts'

const NL = String.fromCharCode(10)
// Meme histoire si l'essentiel des mots forts des deux titres coincide.
export function sameStory(a: string, b: string): boolean {
  const ka = keywords(a), kb = keywords(b), min = Math.min(ka.size, kb.size)
  return min >= 3 && overlap(ka, kb) / min >= 0.6
}
// -- Relais entre deux executions -------------------------------
// Une fonction Supabase est coupee a 150 s, alors que Gemma peut etre sature ou
// reflechir longtemps. Ce qui n'est pas fini est transmis (Carry) a une nouvelle
// execution via retry-later : le resultat d'une recherche n'est jamais perdu.
export interface Carry { retry: number; wide?: boolean; found?: SearchResult; rejected?: string[] }
export interface Next { carry: Carry; waitMs: number }
export const MAX_RETRY = 15
const LIFE = 120000          // duree utile d'une execution
// Supabase peut confier une relance a une execution DEJA entamee : le temps se
// compte depuis son demarrage. Passe 75 s, elle ne recoit plus rien : attendre
// jusque-la garantit une execution neuve.
const BORN = Date.now()
const left = () => LIFE - (Date.now() - BORN)
const freshWait = () => Math.max(0, 80000 - (Date.now() - BORN))
export const readCarry = (v: any): Carry => ({ retry: Number(v?.retry) || 0, wide: v?.wide === true, found: v?.found?.text ? v.found : undefined, rejected: Array.isArray(v?.rejected) ? v.rejected : [] })

// Recherche, ou suite d'une recherche deja faite. next = a poursuivre ailleurs.
export async function searchStep(request: string, mode: SearchMode, carry: Carry): Promise<{ found?: SearchResult; next?: Next; trace: string[] }> {
  if (left() < (carry.found ? 50000 : 80000)) return { next: { carry, waitMs: freshWait() || 5000 }, trace: ['execution deja entamee'] }
  if (carry.found) return { found: carry.found, trace: [...carry.found.trace, '(relais)'] }
  const found = await webSearch(request, mode, 0.3, left(), carry.retry)
  if (!found.text) return { next: { carry: { ...carry, retry: carry.retry + 1 }, waitMs: 60000 }, trace: found.trace }
  // Recherche longue : la redaction et la photo repartent avec une duree neuve.
  if (left() < 70000) return { next: { carry: { ...carry, found }, waitMs: freshWait() }, trace: found.trace }
  return { found, trace: found.trace }
}
// Programme la suite. false = plus de relance possible.
export async function relay(fn: string, body: Record<string, unknown>, next?: Next): Promise<boolean> {
  if (!next || next.carry.retry > MAX_RETRY) { console.error(fn, JSON.stringify(body), 'abandon'); return false }
  for (let i = 0; i < 3; i++) {
    try {
      const res = await tfetch(Deno.env.get('SUPABASE_URL') + '/functions/v1/retry-later', {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'x-cron-secret': Deno.env.get('CRON_SECRET') || '' },
        body: JSON.stringify({ fn, body: { ...body, carry: next.carry }, waitMs: next.waitMs }),
      }, 8000)
      await res.body?.cancel()
      if (res.ok) { console.log(fn, JSON.stringify(body), 'relais, relance', next.carry.retry); return true }
      if (res.status !== 502 && res.status !== 503) break
    } catch (e) { console.error(fn, 'relais', String(e)); break }
    await new Promise((r) => setTimeout(r, 2000))
  }
  return false
}

export interface Story { ok: boolean; reason: string; facts: string; en: string; fr: string; item: NewsItem; logText: string; picture: Picture | null; trace: string[]; next?: Next }
export async function findStory(o: { mode: SearchMode; topic: string; covered: string[]; prompt: (covered: string[]) => string; extra?: string[]; carry?: Carry }): Promise<Story> {
  const start = o.carry || { retry: 0 }
  const trace: string[] = [], rejected: string[] = [...(start.rejected || [])]
  let wide = start.wide === true
  const fail = (reason: string, next?: Next): Story => ({ ok: false, reason, facts: '', en: '', fr: '', item: { theme: '', head: '', summary: '' }, logText: '', picture: null, trace, next })
  const again = (): Next => ({ carry: { retry: start.retry + 1, rejected, wide }, waitMs: freshWait() })
  for (let attempt = 0; attempt < 3; attempt++) {
    // Nouvelle recherche apres un sujet ecarte : ici s'il reste du temps, sinon en relais.
    if (attempt > 0 && left() < 90000) return fail('sujet ecarte, nouvelle recherche', again())
    const ban = rejected.length ? NL + 'REJECTED — outdated or already covered, do NOT return these:' + NL + rejected.map((r) => '- ' + r).join(NL) : ''
    // Un modele trop prudent peut repondre « rien » : on elargit alors la periode.
    const hint = wide ? NL + 'A previous search gave up too early. Accept news from the LAST 48 HOURS and run several different queries: there is always real news to report.' : ''
    const step = await searchStep(o.prompt(o.covered) + ban + hint, o.mode, { retry: start.retry, rejected, wide, found: attempt === 0 ? start.found : undefined })
    trace.push(...step.trace)
    const found = step.found
    if (!found) return fail(step.next?.waitMs ? 'recherche: modeles indisponibles' : 'recherche longue, suite en relais', step.next)
    if (isNone(found.text)) { trace.push('reponse NONE'); wide = true; continue }
    const news = await writeNews(o.topic, found.text, o.extra)
    if (!news) return fail('redaction: structure vide', { carry: { retry: start.retry + 1, rejected, wide, found }, waitMs: 60000 })
    const { theme, head } = news.item
    if (o.covered.some((c) => sameStory(c, head))) { trace.push('DEJA PUBLIE: ' + head); rejected.push(head); continue }
    const before = found.trace.length
    const { outdated, picture } = await checkSources(found, news, left())
    trace.push(...found.trace.slice(before))
    if (outdated) { trace.push('PERIME: ' + head); rejected.push(head); continue }
    return { ok: true, reason: '', facts: found.text, en: news.en, fr: news.fr, item: news.item, logText: (theme ? theme + ' — ' : '') + head, picture, trace }
  }
  return fail('aucune actu recente et inedite', again())
}
