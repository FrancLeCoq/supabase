// ================================================================
//  _shared/news.ts — une actu fiable : recherche, redaction, controle.
//  Un sujet deja publie ou perime est ecarte, et on en cherche un autre.
// ================================================================
import { formatCall, isNone, type NewsItem, type SearchMode, type SearchResult, tfetch, quickSearch, readLongSearch, startLongSearch, writeNews } from './ai.ts'
import { checkSources, keywords, overlap, type Picture } from './article-image.ts'
import { db, ownerPosts, recentTopics, REFUSED, withCredit } from './publish.ts'

const NL = String.fromCharCode(10)
// Meme histoire si l'essentiel des mots forts des deux titres coincide.
export function sameStory(a: string, b: string): boolean {
  const ka = keywords(a), kb = keywords(b), min = Math.min(ka.size, kb.size)
  return min >= 3 && overlap(ka, kb) / min >= 0.6
}
// -- Memoire anti-repetition ------------------------------------
// Les groupes d'une famille partagent leur memoire : une actu du World Roost ne
// revient ni dans le French Coop, ni dans Crypto Coop, ni sur X (memes reseaux).
const FAMILY = {
  news: ['wr_morning', 'wr_eco', 'wr_midday', 'wr_tech', 'wr_evening', 'wr_demand', 'fr_morning', 'fr_eu', 'fr_evening', 'fr_demand', 'morning', 'midday', 'x_post'],
  racing: ['racing_f1_news', 'racing_gp_news'],
}
export type Family = keyof typeof FAMILY
const DAYS = 14
const day = (iso: string) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', day: '2-digit', month: '2-digit' }).format(new Date(iso))
// Sujets des 14 derniers jours, du plus ancien au plus recent : "23/12 titre".
// Les posts du owner comptent partout. pending : aussi ses posts programmes, les brouillons en attente et les refus recents.
export async function published(family: Family, pending = true): Promise<string[]> {
  const slots = 'in.(' + [...FAMILY[family], ...(pending ? [REFUSED] : [])].join(',') + ')', fresh = Date.now() - 48 * 3600000
  const since = encodeURIComponent(new Date(fresh).toISOString())
  const [topics, posts, drafts] = await Promise.all([recentTopics(slots, DAYS * 24), ownerPosts(false, pending),
    pending ? db('publish_drafts?log_text=not.is.null&created_at=gte.' + since + '&log_slot=in.(' + FAMILY[family].join(',') + ')&select=log_text,created_at').then((r) => r ? r.json() : []) : []])
  return [...topics.filter((t) => t.slot !== REFUSED || Date.parse(t.created_at) > fresh).map((t) => ({ at: t.created_at, text: t.summary.slice(0, 160) })), ...posts,
    ...(drafts || []).map((d: any) => ({ at: d.created_at, text: d.log_text.slice(0, 160) }))]
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at)).map((t) => day(t.at) + ' ' + t.text.replace(/\s+/g, ' '))
}
// L'IA compare l'actu a toute la memoire. dup = sujet deja publie ; vague = fourre-tout sans evenement precis.
export async function judge(story: string, covered: string[]): Promise<{ dup: string; vague: boolean }> {
  const out = (await formatCall([
    'You protect a news channel against repeats. ALREADY PUBLISHED (oldest first):',
    ...covered.map((c, i) => (i + 1) + '. ' + c), '',
    'Some published items are personal posts, humorous or in French: only the event they talk about matters.', '',
    'TODAY\'S CANDIDATE:', '---', story, '---',
    'Does the candidate tell a story that was already published?',
    'REPEAT = the same event, decision, death, attack, deal, launch, fine, report or study as a published item, even with other words, another angle, a reaction, a new figure or an extra detail.',
    'NEW = another event, even if it shares the theme, country, company or person of a published item. Also NEW when something decisive has happened SINCE the published item (vote result, verdict, signature, arrest, resignation, ceasefire, winner) and the candidate reports exactly that.',
    'VAGUE = the candidate is not one precise event but a round-up of several topics or a general mood ("tensions rise", "global crises").',
    'Answer with ONE line only: REPEAT <number of the published item>, or NEW, or VAGUE.',
  ].join(NL), 0)).toUpperCase()
  const n = Number(out.match(/REPEAT\D{0,12}(\d+)/)?.[1] || 0)
  if (n && covered[n - 1]) return { dup: covered[n - 1], vague: false }
  // Modele muet : comparaison des mots, comme avant.
  if (!/NEW|VAGUE/.test(out)) return { dup: covered.find((c) => sameStory(c, story.split(NL)[0])) || '', vague: false }
  return { dup: '', vague: /VAGUE/.test(out) }
}

// -- Relais entre deux executions -------------------------------
// Une fonction Supabase est coupee a 150 s, alors que Gemma peut etre sature ou
// reflechir longtemps. Ce qui n'est pas fini est transmis (Carry) a une nouvelle
// execution via retry-later : le resultat d'une recherche n'est jamais perdu.
export interface Carry { retry: number; wide?: boolean; found?: SearchResult; rejected?: string[]; job?: number; unverified?: boolean; checks?: number; wait?: number }
export interface Next { carry: Carry; waitMs: number }
export const MAX_RETRY = 15
const LIFE = 120000          // duree utile d'une execution
// Supabase peut confier une relance a une execution DEJA entamee : le temps se
// compte depuis son demarrage. Passe 75 s, elle ne recoit plus rien : attendre
// jusque-la garantit une execution neuve.
const BORN = Date.now()
const left = () => LIFE - (Date.now() - BORN)
const freshWait = () => Math.max(0, 80000 - (Date.now() - BORN))
export const readCarry = (v: any): Carry => ({ retry: Number(v?.retry) || 0, wide: v?.wide === true, found: v?.found?.text ? v.found : undefined, job: Number(v?.job) || undefined, unverified: v?.unverified === true, checks: Number(v?.checks) || 0, wait: Number(v?.wait) || undefined, rejected: Array.isArray(v?.rejected) ? v.rejected : [] })

// -- Sauvegarde ------------------------------------------------
// Une info trouvee est enregistree AUSSITOT (table news_jobs) : si l'execution
// est coupee, un cron la reprend (resume_stale_news) sans refaire la recherche.
export interface Job { fn: string; body: Record<string, unknown> }
async function openJob(job: Job, carry: Carry): Promise<number | undefined> {
  const res = await db('news_jobs', { method: 'POST', body: JSON.stringify({ fn: job.fn, body: job.body, carry }) }, 'return=representation')
  return res ? Number((await res.json())?.[0]?.id) || undefined : undefined
}
// A appeler juste avant de publier. false = deja pris par une autre execution.
export async function closeJob(id?: number): Promise<boolean> {
  if (!id) return true
  const res = await db('news_jobs?id=eq.' + id, { method: 'DELETE' }, 'return=representation')
  return !res || (await res.json()).length > 0
}

// Recherche, ou suite d'une recherche deja faite. next = a poursuivre ailleurs.
export async function searchStep(request: string, mode: SearchMode, carry: Carry, job?: Job): Promise<{ found?: SearchResult; next?: Next; job?: number; trace: string[] }> {
  // Gemma reflechit (5 min au plus) : on repasse voir toutes les 40 s.
  if (carry.wait) {
    const trace: string[] = [], r = await readLongSearch(carry.wait, trace)
    if (r === 'pending') return { next: { carry, waitMs: 40000 }, trace: ['Gemma reflechit'] }
    carry = { ...carry, wait: undefined, ...(r ? { found: r } : { retry: carry.retry + 1 }) }
    if (!r) return { next: { carry, waitMs: 30000 }, trace }
    if (job && !isNone(r.text)) carry = { ...carry, job: await openJob(job, carry) }
  }
  if (left() < (carry.found ? 50000 : 80000)) return { next: { carry, waitMs: freshWait() || 5000 }, trace: ['execution deja entamee'] }
  // Info deja en main : on signale qu'elle est en cours (sinon le cron de reprise
  // la relancerait en double). Ligne disparue = deja publiee ailleurs, on s'arrete.
  if (carry.found && carry.job) {
    const res = await db('news_jobs?id=eq.' + carry.job, { method: 'PATCH', body: JSON.stringify({ updated_at: new Date().toISOString(), carry }) }, 'return=representation')
    if (res && !(await res.json()).length) return { trace: ['deja traitee par une autre execution'] }
  }
  if (carry.found) return { found: carry.found, job: carry.job, trace: [...carry.found.trace, '(relais)'] }
  const trace: string[] = [], found = await quickSearch(request, mode, 0.3, carry.retry, false, left() - 5000, trace)
  if (!found) {
    const wait = await startLongSearch(request, 0.3, carry.retry)
    return { next: { carry: wait ? { ...carry, wait } : { ...carry, retry: carry.retry + 1 }, waitMs: wait ? 40000 : 60000 }, trace }
  }
  if (job && !isNone(found.text)) carry = { ...carry, job: await openJob(job, { ...carry, found }) }
  // Recherche longue : la redaction et la photo repartent avec une duree neuve.
  if (left() < 70000) return { next: { carry: { ...carry, found }, waitMs: freshWait() }, trace: found.trace }
  return { found, job: carry.job, trace: found.trace }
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

export interface Story { ok: boolean; reason: string; facts: string; en: string; fr: string; item: NewsItem; logText: string; picture: Picture | null; trace: string[]; next?: Next; job?: number; review?: boolean; wide?: boolean }
// covered : resultat de published(). La consigne de recherche n'a pas a en parler, elle est completee ici.
export async function findStory(o: { job?: Job; photo?: boolean; mode: SearchMode; topic: string; covered: string[]; prompt: string; extra?: string[]; carry?: Carry }): Promise<Story> {
  const start = o.carry || { retry: 0 }
  const trace: string[] = [], rejected: string[] = [...(start.rejected || [])]
  let wide = start.wide === true, unverified = start.unverified === true
  const fail = (reason: string, next?: Next): Story => ({ ok: false, reason, facts: '', en: '', fr: '', item: { theme: '', head: '', summary: '' }, logText: '', picture: null, trace, next })
  const again = (): Next => ({ carry: { retry: start.retry + 1, rejected, wide, unverified }, waitMs: freshWait() })
  const rules = NL + 'Report ONE single precise event, with its date. Never a round-up of several topics, never a general overview or mood.'
    + (o.covered.length ? NL + 'ALREADY PUBLISHED (day/month) — these stories are forbidden, even from another angle, with a new figure or in other words. Choose a DIFFERENT event. Only exception: something decisive has happened since (vote result, verdict, signature, arrest, resignation, ceasefire).' + NL + o.covered.slice(-70).map((c) => '- ' + c).join(NL) : '')
  for (let attempt = 0; attempt < 3; attempt++) {
    // Nouvelle recherche apres un sujet ecarte : ici s'il reste du temps, sinon en relais.
    if (attempt > 0 && left() < 90000) return fail('sujet ecarte, nouvelle recherche', again())
    const ban = rejected.length ? NL + 'REJECTED — outdated or already covered, do NOT return these:' + NL + rejected.map((r) => '- ' + r).join(NL) : ''
    // Un modele trop prudent peut repondre « rien » : on elargit alors la periode.
    const hint = wide ? NL + 'A previous search gave up too early. Accept news from the LAST 48 HOURS and run several different queries: there is always real news to report.' : ''
    const step = await searchStep(o.prompt + rules + ban + hint, o.mode, { retry: start.retry, rejected, wide, unverified, ...(attempt === 0 ? { found: start.found, job: start.job, wait: start.wait } : {}) }, o.job)
    trace.push(...step.trace)
    const found = step.found
    if (!found) return fail(step.next?.waitMs ? 'recherche: modeles indisponibles' : 'recherche longue, suite en relais', step.next)
    if (isNone(found.text)) { trace.push('reponse NONE'); wide = true; continue }
    const news = await writeNews(o.topic, found.text, o.extra)
    if (!news) return fail('redaction: structure vide', { carry: { retry: start.retry + 1, rejected, wide, unverified, found, job: step.job }, waitMs: 60000 })
    const { theme, head } = news.item
    const { dup, vague } = o.covered.length ? await judge(head + NL + news.item.summary, o.covered) : { dup: '', vague: false }
    // Un fourre-tout n'est refuse qu'une fois. Deux refus : on elargit la periode.
    if (dup || (vague && !rejected.length)) {
      trace.push((dup ? 'DEJA PUBLIE (' + dup.slice(0, 60) + '): ' : 'TROP VAGUE: ') + head); rejected.push(head)
      if (rejected.length > 1) wide = true
      await closeJob(step.job); continue
    }
    const before = found.trace.length
    // 4 passages au plus pour verifier l'info ; ensuite le owner tranche.
    const checks = attempt === 0 ? start.checks || 0 : 0, strict = o.mode === 'scheduled' && checks < 4
    const { outdated, verified, busy, picture } = await checkSources(found, news, left(), o.photo !== false, strict && !unverified)
    trace.push(...found.trace.slice(before))
    if (outdated) { trace.push('PERIME: ' + head); rejected.push(head); await closeJob(step.job); continue }
    // Aucun article retrouve : on tente un autre sujet une fois, puis on laisse
    // le owner trancher (review) plutot que de publier une info invérifiable.
    // Recherche saturee : l'info est gardee, la verification est retentee plus tard.
    if (!verified && busy && strict) return fail('verification en attente', { carry: { retry: start.retry, rejected, wide, unverified, found, job: step.job, checks: checks + 1 }, waitMs: 60000 })
    if (!verified && !busy && !unverified && o.mode === 'scheduled') { trace.push('NON VERIFIE: ' + head); unverified = true; rejected.push(head); await closeJob(step.job); continue }
    return { ok: true, reason: '', facts: found.text, job: step.job, review: !verified, wide, en: withCredit(news.en, picture?.credit), fr: withCredit(news.fr, picture?.credit), item: news.item, logText: (theme ? theme + ' — ' : '') + head, picture, trace }
  }
  return fail('aucune actu recente et inedite', again())
}
