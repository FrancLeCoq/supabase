// ================================================================
//  _shared/ai.ts — appels Gemini / Gemma communs aux fonctions.
//
//  RECHERCHE WEB (Google Search grounding) :
//    * actus programmees  -> Gemini 2.5 Flash-Lite (20 requetes/jour en offre
//                            gratuite), puis Gemma si quota
//    * actus a la demande -> Gemma (le owner valide avant publication),
//                            puis Gemini 2.5 Flash-Lite si Gemma est indispo
//  REDACTION / TRADUCTION : Gemini 3.5 Flash-Lite, repli 3.1 Flash-Lite.
// ================================================================
const NL = String.fromCharCode(10)

const FLASH_LITE = 'gemini-2.5-flash-lite'
const GEMMA = 'gemma-4-26b-a4b-it'
const GEMMA_BACKUP = 'gemma-4-31b-it'   // dernier recours : le 26B est parfois surcharge (503)
// Recherche secondaire (date et photo) : n'entame pas les 20 requetes/jour de
// 2.5 Flash-Lite, reservees aux actus programmees.
export const QUICK_SEARCH = [GEMMA]
export type SearchMode = 'scheduled' | 'demand'
const SEARCH_MODELS: Record<SearchMode, string[]> = {
  scheduled: [FLASH_LITE, GEMMA, GEMMA_BACKUP],
  demand: [GEMMA, FLASH_LITE, GEMMA_BACKUP],
}
const FORMAT_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite']

export async function tfetch(input: string, init: RequestInit = {}, ms = 10000): Promise<Response> {
  return await globalThis.fetch(input, { ...init, signal: AbortSignal.timeout(ms) })
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

function geminiUrl(model: string): string {
  return 'https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent?key=' + (Deno.env.get('GEMINI_API_KEY') || '')
}
// Gemma renvoie aussi son raisonnement (parts "thought") : on l'ecarte.
function extractText(data: any): string {
  const parts = data?.candidates?.[0]?.content?.parts || []
  return parts.filter((p: any) => p && p.text && !p.thought).map((p: any) => p.text).join('').trim()
}

export interface Source { uri: string; title: string }
export interface SearchResult { text: string; sources: Source[]; model: string; trace: string[] }

// Recherche web. text = '' si tous les modeles echouent. sources = pages
// citees par Google (sert a retrouver la photo de l'article).
// La date du jour est toujours rappelee : sans elle, « dernieres 24 h » peut
// remonter de vieux articles.
export async function webSearch(request: string, mode: SearchMode, temperature = 0.4, models = SEARCH_MODELS[mode], budgetMs = 100000): Promise<SearchResult> {
  const now = new Date()
  const prompt = 'TODAY IS ' + now.toUTCString().slice(0, 16) + ' (' + now.toISOString().slice(11, 16) + ' UTC). Check the publication date of every source: a story whose key event is older than the requested period is NOT acceptable. Rely ONLY on the search results, never on memory, and NEVER change the date of an event to make it look recent. If a first query returns nothing recent, run several other queries (add the date, or names of major media) before giving up.' + NL + NL + request
  const trace: string[] = []
  // Une fonction Supabase est coupee a 150 s : la recherche ne depasse pas son budget.
  const end = Date.now() + budgetMs
  for (const model of models) {
    for (let attempt = 0; attempt < 4; attempt++) {
      const t0 = Date.now()
      if (end - t0 < 8000) { trace.push('budget de temps epuise'); return { text: '', sources: [], model: '', trace } }
      try {
        const res = await tfetch(geminiUrl(model), {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }], tools: [{ google_search: {} }], generationConfig: { temperature } }),
        }, Math.min(model === FLASH_LITE ? 30000 : 55000, end - t0))
        if (!res.ok) {
          const err = await res.text()
          const quota = (err.match(/"quotaId"\s*:\s*"([^"]+)"/) || [])[1] || '', limit = (err.match(/"quotaValue"\s*:\s*"?(\d+)/) || [])[1] || ''
          trace.push(model + ' HTTP ' + res.status + (quota ? ' ' + quota + ' (' + limit + ')' : ''))
          console.warn('webSearch', model, res.status, quota, limit, err.slice(0, 160))
          // 5xx rapide = surcharge passagere : on insiste (3 s, 6 s, 9 s). 429 = quota : modele suivant.
          if (res.status >= 500 && attempt < 3 && Date.now() - t0 < 10000) { await sleep(3000 * (attempt + 1)); continue }
          break
        }
        const data = await res.json()
        const text = extractText(data)
        if (!text) { trace.push(model + ' vide'); break }
        const chunks = data?.candidates?.[0]?.groundingMetadata?.groundingChunks || []
        const sources = chunks.map((c: any) => ({ uri: String(c?.web?.uri || ''), title: String(c?.web?.title || '') })).filter((s: Source) => s.uri)
        trace.push(model + ' OK ' + (Date.now() - t0) + 'ms')
        return { text, sources, model, trace }
      } catch (e) { trace.push(model + ' ' + String(e).slice(0, 80)); console.error('webSearch exception', model, String(e)); break }
    }
  }
  return { text: '', sources: [], model: '', trace }
}
export function isNone(s: string): boolean { return !s || /^[\s*`"]*NONE\b/i.test(s) }

// Redaction : 2 tours (3.5 puis 3.1), pause ~7 s entre les deux si quota/minute.
export async function formatCall(prompt: string, temperature = 0.4): Promise<string> {
  for (let attempt = 0; attempt < 2; attempt++) {
    for (const model of FORMAT_MODELS) {
      try {
        const res = await tfetch(geminiUrl(model), {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { temperature, maxOutputTokens: 2048 } }),
        }, 25000)
        if (!res.ok) { console.warn('formatCall HTTP', res.status, model); continue }
        const out = extractText(await res.json())
        if (out) return out
      } catch (e) { console.error('formatCall exception', model, String(e)) }
    }
    if (attempt === 0) await sleep(7000)
  }
  return ''
}

// ── News au format epure : accroche + explication, rien d'autre ──
export interface NewsItem { theme: string; head: string; summary: string }
export function newsPrompt(topic: string, facts: string, lang: 'English' | 'French', extra: string[] = []): string {
  return [
    'You are a reliable news editor. Using ONLY the facts below, write ONE clear ' + topic + ' item IN ' + lang.toUpperCase() + ', in plain, natural language.',
    'FACTS:', '---', facts, '---',
    'Output EXACTLY these three lines (nothing before or after):',
    'THEME: <1 to 3 word category, internal use only>',
    'HEAD: <ONE short headline sentence, no emoji>',
    'SUMMARY: <1 to 2 short sentences that explain it — the essential only, no emoji>',
    'RULES:',
    '- Cover a SINGLE story: the most important one in the facts.',
    '- NEVER invent figures, names or outcomes. Neutral and factual: no opinion, no commentary, no hype, no financial advice.',
    '- Never mention that details are missing or unknown.',
    '- SUMMARY adds information; it does not repeat HEAD.',
    ...extra,
    '- Keep the markers THEME:, HEAD:, SUMMARY: in English. Values in ' + lang.toUpperCase() + '.',
    '- If the facts are empty, output only: NONE',
  ].join(NL)
}
export function parseNews(s: string): NewsItem {
  const out: NewsItem = { theme: '', head: '', summary: '' }
  for (const raw of (s || '').split(NL)) {
    const m = raw.replace(/\*\*/g, '').trim().match(/^(THEME|HEAD|SUMMARY)\s*:\s*(.*)$/i)
    if (m) out[m[1].toLowerCase() as keyof NewsItem] = m[2].trim()
  }
  return out
}
export function esc(s: string): string { return (s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') }
export function stripTags(s: string): string { return (s || '').replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&') }
export function buildNews(p: NewsItem): string {
  return ['🚨 ' + esc(p.head), esc(p.summary)].filter((x) => x && x !== '🚨 ').join(NL + NL)
}
// Redige l'EN d'apres les faits, puis le FR d'apres l'EN : les faits peuvent
// contenir plusieurs sujets, les deux langues doivent raconter LE MEME.
export async function writeNews(topic: string, facts: string, extra: string[] = []): Promise<{ en: string; fr: string; item: NewsItem } | null> {
  const enP = parseNews(await formatCall(newsPrompt(topic, facts, 'English', extra)))
  const frFacts = enP.head ? enP.head + NL + enP.summary : facts
  const frP = parseNews(await formatCall(newsPrompt(topic, frFacts, 'French', [...extra, '- Keep exactly the same story and the same facts: this is the French version of the text above.'])))
  if (!enP.head && !frP.head) return null
  const item = enP.head ? enP : frP
  return { en: buildNews(item), fr: buildNews(frP.head ? frP : enP), item }
}
