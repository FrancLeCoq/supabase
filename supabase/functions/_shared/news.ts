// ================================================================
//  _shared/news.ts — une actu fiable : recherche, redaction, controle.
//  Le sujet vient d'abord de la presse (press.ts), sinon d'une recherche Google.
//  Plusieurs evenements sont rapportes ; le premier qui est du jour et pas deja
//  publie est retenu. Un sujet ecarte ne revient pas. Une grosse actu qui evolue
//  revient par sa suite (press.ts, FOLLOW) : seul le fait nouveau est compare.
// ================================================================
import { formatCall, isNone, type NewsItem, type SearchMode, type SearchResult, tfetch, quickSearch, readLongSearch, startLongSearch, writeNews } from './ai.ts'
import { checkSources, keywords, overlap, type Picture } from './article-image.ts'
import { FOLLOW, type Press, pressEvents } from './press.ts'
import type { Tag } from './photo-title.ts'
import { db, MEMORY_DAYS, ownerPosts, recentTopics, REFUSED, withCredit } from './publish.ts'
import { newsChars } from './settings.ts'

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
  news: ['wr_morning', 'wr_eco', 'wr_midday', 'wr_tech', 'wr_evening', 'wr_demand', 'fr_morning', 'fr_eu', 'fr_evening', 'fr_demand', 'morning', 'midday', 'x_post', 'people'],
  racing: ['racing_f1_news', 'racing_gp_news'],
}
export type Family = keyof typeof FAMILY
const day = (iso: string) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', day: '2-digit', month: '2-digit' }).format(new Date(iso))
// Titre ET resume : sans le resume, un detail deja publie passerait pour une suite.
const KEEP = 420, brief = (c: string) => c.slice(0, 166)   // brief : le titre seul, pour les consignes de recherche
// Sujets des 7 derniers jours, du plus ancien au plus recent : "23/12 titre".
// Les posts du owner comptent partout. pending : aussi ses posts programmes, les brouillons en attente et les refus recents.
export async function published(family: Family, pending = true): Promise<string[]> {
  const slots = 'in.(' + [...FAMILY[family], ...(pending ? [REFUSED] : [])].join(',') + ')', fresh = Date.now() - 48 * 3600000
  const since = encodeURIComponent(new Date(fresh).toISOString())
  const [topics, posts, drafts] = await Promise.all([recentTopics(slots, MEMORY_DAYS * 24), ownerPosts(false, pending),
    pending ? db('publish_drafts?log_text=not.is.null&created_at=gte.' + since + '&log_slot=in.(' + FAMILY[family].join(',') + ')&select=log_text,created_at').then((r) => r ? r.json() : []) : []])
  return [...topics.filter((t) => t.slot !== REFUSED || Date.parse(t.created_at) > fresh).map((t) => ({ at: t.created_at, text: t.summary.slice(0, KEEP) })), ...posts,
    ...(drafts || []).map((d: any) => ({ at: d.created_at, text: d.log_text.slice(0, KEEP) }))]
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at)).map((t) => day(t.at) + ' ' + t.text.replace(/\s+/g, ' '))
}
// -- Evenements rapportes par une recherche ----------------------
export interface Event { head: string; date: string; text: string }
// Jour a Paris, il y a n jours : "2026-12-25".
export const parisDay = (ago = 0) => new Date(Date.now() - ago * 86400000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' })
// "EVENT 1: titre / DATE: 2026-12-25 / faits". Sans ces reperes, tout le texte est un seul evenement.
export function readEvents(text: string): Event[] {
  // [1.4] : renvois aux sources ajoutes par le modele, a ne pas prendre pour des chiffres.
  const blocks = text.replace(/\s*\[\d+(?:\.\d+)*(?:\s*,\s*\d+(?:\.\d+)*)*\]/g, '').split(/^(?=[^\p{L}\d\n]*EVENT\s*\d)/imu).map((b) => b.trim()).filter(Boolean)
  const marked = blocks.filter((b) => /^[^\p{L}\d]*EVENT\s*\d/iu.test(b))
  return (marked.length ? marked : [text.trim()]).map((b) => ({
    text: b, date: b.match(/\bDATE\W{0,8}(20\d\d-\d\d-\d\d)/i)?.[1] || '',
    head: b.split(NL)[0].replace(/^[^\p{L}\d]*EVENT\s*\d+[^\p{L}\d$€"«]*/iu, '').replace(/[*_]+/g, '').trim().slice(0, 160),
  }))
}
// Verdict de l'IA sur chaque evenement, compare a toute la memoire. dup = meme fait deja publie ;
// known = suite d'un sujet deja publie ; old = plus vieux que maxAge jours (0 = sans limite) ;
// vague = fourre-tout sans evenement precis.
export interface Verdict { dup: string; known: string; old: boolean; vague: boolean }
// racing : un complement compte aussi comme une suite, l'actu y avance par petites etapes.
const COMPLEMENT = 'This channel covers Formula 1 and MotoGP, where a story grows step by step. So a COMPLEMENT is also an UPDATE: a published item tells the story, and the candidate brings a solid new fact that none of them tells and that a fan would want to know: the official confirmation of a rumour or of talks, the signature, the length or the terms of a contract, the name of the replacement, a medical report or a return date, the real reason of a decision, a penalty, an appeal, a sale price, a new technical fact. A driver, rider or team boss who only comments on the published fact, a recap or the same news in another outlet stays a REPEAT.'
export async function judge(events: Event[], covered: string[], maxAge = 0, racing = false): Promise<Verdict[]> {
  const limit = maxAge ? parisDay(maxAge) : '', late = (e: Event) => !!limit && !!e.date && e.date < limit
  const letter = (i: number) => String.fromCharCode(65 + i), ask = events.map((e, i) => ({ e, i })).filter(({ e }) => !late(e))
  const out = ask.length ? await formatCall([
    'You choose the news of a channel that only publishes fresh news and never repeats itself.' + (limit ? ' TODAY IS ' + parisDay() + '.' : ''),
    'ALREADY PUBLISHED (day/month, oldest first):', ...(covered.length ? covered.map((c, i) => (i + 1) + '. ' + c) : ['(nothing yet)']), '',
    'Some published items are personal posts, humorous or in French: only the event they talk about matters.', '',
    'CANDIDATES, each one judged separately against the list above:',
    ...ask.map(({ e, i }) => '--- ' + letter(i) + ' ---' + NL + e.text.slice(0, 1200)), '---',
    'Would a reader who saw the published items learn something important from the candidate?',
    ...(limit ? ['OLD = the newest fact it reports happened before ' + limit + ', even if a recent article talks about it.'] : []),
    'First find ALL the published items about the same story, and read the most recent one: what matters is whether ITS reader already knows the main fact of the candidate.',
    'REPEAT = the same fact as a published item: same event, decision, death, attack, deal, launch, fine or report, told with other words, another angle, a comment, or a minor detail (a toll that barely moves).',
    'UPDATE = the same story as a published item, but something important has happened SINCE: a truce taking effect, a vote, a verdict, an appeal, an arrest, a claim of responsibility, a resignation, a much heavier toll, a new poll or new official figures, the author or the cause officially identified (a mystery drone turns out to be a Russian missile), an ambassador summoned, sanctions or military action in response. If any published item already reports that development, it is a REPEAT of that item, not an UPDATE.',
    'NEW = another event, even if it shares the theme, country, company or person of a published item. Two different polls or two different reports are always two different events, and so are two disasters, attacks or accidents in two different places (floods in Kinshasa, a storm in Texas).',
    ...(racing ? [COMPLEMENT] : []),
    ...(ask.some(({ e }) => e.text.includes(FOLLOW)) ? ['A candidate marked FOLLOW-UP continues a story you already covered: compare ONLY the fact of its EVENT line. It is a REPEAT only if a published item already tells this very fact. A retaliation, a new strike, a toll, a decision, an emergency meeting or the official reaction of a government or an international body is an UPDATE.'] : []),
    'VAGUE = not one precise event but a round-up of several topics or a general mood ("tensions rise", "global crises").',
    'Answer with one line per candidate and nothing else: <letter> ' + (limit ? 'OLD, or <letter> ' : '') + 'REPEAT <number of the published item>, or <letter> UPDATE <number of the published item>, or <letter> NEW, or <letter> VAGUE.',
  ].join(NL), 0) : ''
  return events.map((e, i) => {
    if (late(e)) return { dup: '', known: '', old: true, vague: false }
    const m = out.match(new RegExp('^\\W*' + letter(i) + '\\W+(OLD|REPEAT|UPDATE|NEW|VAGUE)\\D{0,12}(\\d*)', 'im')), word = (m?.[1] || '').toUpperCase(), item = covered[Number(m?.[2] || 0) - 1] || ''
    // Modele muet : comparaison des mots.
    const dup = !m ? covered.find((c) => sameStory(brief(c), e.head)) || '' : word === 'REPEAT' ? item : ''
    return { dup, known: word === 'UPDATE' ? item : '', old: word === 'OLD', vague: word === 'VAGUE' }
  })
}

// -- Relais entre deux executions -------------------------------
// Une fonction Supabase est coupee a 150 s, alors que Gemma peut etre sature ou
// reflechir longtemps. Ce qui n'est pas fini est transmis (Carry) a une nouvelle
// execution via retry-later : le resultat d'une recherche n'est jamais perdu.
export interface Carry { retry: number; wide?: boolean; found?: SearchResult; rejected?: string[]; job?: number; unverified?: boolean; checks?: number; wait?: number; dry?: number; leads?: string[] }
export interface Next { carry: Carry; waitMs: number }
export const MAX_RETRY = 15
const LIFE = 120000          // duree utile d'une execution
// Supabase peut confier une relance a une execution DEJA entamee : le temps se
// compte depuis son demarrage. Passe 75 s, elle ne recoit plus rien : attendre
// jusque-la garantit une execution neuve.
const BORN = Date.now()
const left = () => LIFE - (Date.now() - BORN)
const freshWait = () => Math.max(0, 80000 - (Date.now() - BORN))
export const readCarry = (v: any): Carry => ({ retry: Number(v?.retry) || 0, wide: v?.wide === true, found: v?.found?.text ? v.found : undefined, job: Number(v?.job) || undefined, unverified: v?.unverified === true, checks: Number(v?.checks) || 0, wait: Number(v?.wait) || undefined, dry: Number(v?.dry) || 0, leads: Array.isArray(v?.leads) ? v.leads : undefined, rejected: Array.isArray(v?.rejected) ? v.rejected : [] })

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
  if (carry.found) return { found: carry.found, job: carry.job, trace: [...carry.found.trace, '(info en main)'] }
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

export interface Story { ok: boolean; reason: string; facts: string; en: string; fr: string; tag: Tag; item: NewsItem; logText: string; picture: Picture | null; trace: string[]; next?: Next; job?: number; review?: boolean; wide?: boolean; doubt?: string; sources?: SearchResult['sources'] }   // doubt : erreurs relevees par le controle final (a la demande seulement)
export const PRESS_RULES = [
  '- The facts are press articles about the event given on the first line. That line is only a label: the articles prevail. Ignore anything they say about other events, and write in your own words.',
  '- Use the newest state of the facts. If the articles give different figures, use the one of the most recent article, or "at least". A claim or an accusation stays attributed to its author.',
  '- Keep the exact degree of certainty, in HEAD too: "likely", "probably", "suspected" or "alleged" in the articles must stay in your text, never turned into a fact. If one article is more affirmative than the others, follow the most cautious ones.',
]
const MAX_DRY = 5   // recherches de suite sans rien de publiable : le creneau est saute, le quota sert aux suivants
// covered : resultat de published(). maxAge : 1 = evenement d'hier ou d'aujourd'hui, 0 = sans limite.
// press : lire d'abord la presse ; Google ne sert que si elle ne donne rien de publiable.
// single : un seul evenement demande (tendance X). Le reste de la consigne est complete ici.
export async function findStory(o: { job?: Job; photo?: boolean; mode: SearchMode; topic: string; covered: string[]; prompt: string; extra?: string[]; carry?: Carry; maxAge?: number; single?: boolean; press?: Press }): Promise<Story> {
  const start = o.carry || { retry: 0 }, maxAge = o.maxAge ?? 1, racing = /^(f1|motogp|racing)$/.test(o.press?.beat || '')
  const trace: string[] = [], rejected: string[] = [...(start.rejected || [])]
  let wide = start.wide === true, unverified = start.unverified === true, dry = start.dry || 0, leads = start.leads, held = start.found, job = start.job
  const fail = (reason: string, next?: Next): Story => ({ ok: false, reason, facts: '', en: '', fr: '', tag: { en: '', fr: '' }, item: { theme: '', head: '', summary: '' }, logText: '', picture: null, trace, next })
  const state = () => ({ rejected: rejected.slice(-16), wide, unverified, dry, leads })
  const again = (): Next => ({ carry: { retry: start.retry + 1, ...state() }, waitMs: freshWait() })
  const refuse = (why: string, head: string) => { trace.push(why + ': ' + head); rejected.push(head) }
  const rules = (o.covered.length ? NL + NL + 'ALREADY PUBLISHED (day/month). Never report the same fact again, even from another angle or in other words. A story of this list is acceptable ONLY if ' + (racing ? 'there is a solid new fact since (official confirmation, signature, contract terms, replacement, medical report, return date, penalty, appeal)' : 'something important has happened since (vote, verdict, arrest, truce taking effect, much heavier toll, new poll, new official figures)') + ': then report that new fact.' + NL + o.covered.slice(-70).map((c) => '- ' + brief(c)).join(NL) : '')
    + (maxAge ? NL + NL + 'FRESHNESS: the event ITSELF must have happened between ' + parisDay(maxAge) + ' and ' + parisDay() + '. A recent article about an older decision, fine, launch, attack or death is NOT acceptable. A smaller story of today is always better than a big story of last week.' : '')
    + NL + NL + (o.single ? 'Report ONE single precise event, with its date. Never a round-up of several topics, never a general overview or mood.' : [
      'OUTPUT FORMAT (it replaces any instruction above about choosing a single story): give 4 DIFFERENT events, the most important first, each one exactly like this:',
      'EVENT 1: <headline in one line>',
      'DATE: <YYYY-MM-DD, the day the event itself happened according to the sources, not the day of the article>',
      '<3 to 6 short factual lines about this event only>',
      'Each event is ONE precise fact, never a round-up of several topics, a general overview or a mood. Fewer than 4 real events of the period: give only those.'].join(NL))
  if (o.press && !leads && !held && !start.wait && !start.retry) {
    if (left() < 90000) return fail('execution deja entamee', { carry: start, waitMs: freshWait() || 5000 })
    const p = await pressEvents(o.press, o.covered.map(brief), maxAge || 1, o.covered)
    leads = p.leads; held = p.found
    if (!held) trace.push(...p.trace)
    else if (o.job) job = await openJob(o.job, { retry: 0, ...state(), found: held })
  }
  for (let attempt = 0; attempt < 3; attempt++) {
    if (dry >= MAX_DRY) return fail('rien de frais et d\'inedit apres ' + dry + ' recherches')
    // Nouvelle recherche apres un refus : ici s'il reste du temps, sinon en relais.
    if (attempt > 0 && left() < 90000) return fail('sujets ecartes, nouvelle recherche', again())
    const ban = rejected.length ? NL + NL + 'REJECTED — outdated or already covered, do NOT return these:' + NL + rejected.slice(-16).map((r) => '- ' + r).join(NL) : ''
    // Rien trouve ou tout refuse : on elargit les sujets, jamais la periode.
    const hint = wide ? NL + NL + 'The previous search only brought back known stories. Run several DIFFERENT queries now, with today\'s date: other countries, other sectors, other media. There is always real news of the day, even smaller.' : ''
    const lead = leads?.length ? NL + NL + 'The major outlets are also reporting these stories right now. Search them first when they fit the request and are not already covered:' + NL + leads.map((l) => '- ' + l).join(NL) : ''
    const step = await searchStep(o.prompt + rules + lead + ban + hint, o.mode, { retry: start.retry, ...state(), ...(attempt === 0 ? { found: held, job, wait: start.wait } : {}) }, o.job)
    trace.push(...step.trace)
    const found = step.found
    if (!found) return fail(step.next?.waitMs ? 'recherche: modeles indisponibles' : 'recherche longue, suite en relais', step.next)
    if (isNone(found.text)) { trace.push('reponse NONE'); wide = true; dry++; continue }
    const events = o.single ? [{ ...readEvents(found.text)[0], text: found.text }] : readEvents(found.text)
    const verdicts = await judge(events, o.covered, maxAge, racing), hadRefusals = rejected.length > 0
    const good: { e: Event; known: string }[] = [], blurry: typeof good = []
    events.forEach((e, i) => {
      const v = verdicts[i]
      if (v.old) refuse('PAS DU JOUR' + (e.date ? ' (' + e.date + ')' : ''), e.head)
      else if (v.dup) refuse('DEJA PUBLIE (' + v.dup.slice(0, 60) + ')', e.head)
      else (v.vague ? blurry : good).push({ e, known: v.known })
    })
    // Un fourre-tout n'est accepte que faute de mieux, apres un premier refus.
    if (!good.length && blurry.length) { if (hadRefusals) good.push(blurry[0]); else blurry.forEach(({ e }) => refuse('TROP VAGUE', e.head)) }
    if (good.length) dry = 0
    for (let n = 0; n < good.length; n++) {
      const { e, known } = good[n], rest = good.slice(n), one: SearchResult = { ...found, text: e.text, sources: found.sources.filter((s) => !s.head || s.head === e.head) }, last = n === good.length - 1
      // Plus le temps de rediger et de verifier : les evenements restants partent en relais, sans nouvelle recherche.
      if (n && left() < 75000) return fail('evenement suivant en relais', { carry: { retry: start.retry, ...state(), found: { ...found, text: rest.map((g) => g.e.text).join(NL + NL) }, job: step.job }, waitMs: freshWait() })
      const news = await writeNews(o.topic, e.text, [...(o.extra || []), ...(found.model === 'presse' ? PRESS_RULES : []), ...(e.text.includes(FOLLOW) ? ['- This is a follow-up: HEAD gives the new fact of the EVENT line and nothing older. SUMMARY explains it, and recalls the background in a few words for readers who missed it.'] : []), ...(known ? ['- Readers already know this: "' + known.slice(6, 400) + '". HEAD must give what has happened SINCE.'] : [])], await newsChars())
      if (!news || (news.unchecked && o.mode === 'scheduled')) return fail(news ? 'controle final indisponible' : 'redaction: structure vide', { carry: { retry: start.retry + 1, ...state(), found: { ...found, text: rest.map((g) => g.e.text).join(NL + NL) }, job: step.job }, waitMs: 60000 })
      const { theme, head } = news.item, before = found.trace.length
      if (news.fixed) trace.push('CORRIGE: ' + news.fixed)
      if (news.errors && o.mode === 'scheduled') { refuse('CONTRAIRE AUX ARTICLES (' + news.errors + ')', head); continue }
      // 4 passages au plus pour verifier l'info ; ensuite le owner tranche.
      const checks = attempt === 0 && !n ? start.checks || 0 : 0, strict = o.mode === 'scheduled' && checks < 4
      const { outdated, verified, busy, picture } = await checkSources(one, news, left(), o.photo !== false, strict && !(unverified && last), maxAge ? maxAge + 1 : 5)
      trace.push(...found.trace.slice(before))
      if (outdated) { refuse('PERIME', head); continue }
      // Aucun article retrouve : evenement suivant, puis une autre recherche ; ensuite
      // le owner tranche (review) plutot que de publier une info invérifiable.
      // Recherche saturee : l'info est gardee, la verification est retentee plus tard.
      if (!verified && busy && strict) return fail('verification en attente', { carry: { retry: start.retry, ...state(), found: { ...found, text: rest.map((g) => g.e.text).join(NL + NL) }, job: step.job, checks: checks + 1 }, waitMs: 60000 })
      if (!verified && !busy && o.mode === 'scheduled' && !(unverified && last)) { refuse('NON VERIFIE', head); if (last) unverified = true; continue }
      if (known) trace.push('SUITE DE (' + known.slice(0, 60) + ')')
      return { ok: true, reason: '', facts: e.text, job: step.job, review: !verified, wide, doubt: news.errors, en: withCredit(news.en, picture?.credit), fr: withCredit(news.fr, picture?.credit), tag: news.tag, item: news.item, sources: one.sources, logText: (theme ? theme + ' — ' : '') + head + ' ' + news.item.summary, picture, trace }
    }
    wide = true; dry++
    await closeJob(step.job)
  }
  return fail('aucune actu recente et inedite', again())
}
