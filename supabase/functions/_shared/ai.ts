// ================================================================
//  _shared/ai.ts — appels Gemini / Gemma communs aux fonctions.
//
//  RECHERCHE WEB (Google Search grounding) :
//    * actus programmees  -> Gemini 2.5 Flash-Lite (20 requetes/jour en offre
//                            gratuite), puis Gemma
//    * actus a la demande -> Gemma (le owner valide avant publication), puis
//                            Flash-Lite seulement apres deux relances
//    Gemma : 26B puis 31B en alternance, avec des pauses. Une reponse peut
//    prendre plusieurs minutes : voir searchStep (news.ts) pour les relais.
//  REDACTION / TRADUCTION : Gemini 3.5 Flash-Lite, repli 3.1 Flash-Lite.
// ================================================================
import { db } from './publish.ts'

const NL = String.fromCharCode(10)

const FLASH_LITE = 'gemini-2.5-flash-lite'
const GEMMA = ['gemma-4-26b-a4b-it', 'gemma-4-31b-it']   // ancrage de recherche « Default »
export type SearchMode = 'scheduled' | 'demand'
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

// Quota du JOUR epuise : le modele est mis de cote (table model_pause) jusqu'a
// sa remise a zero par Google, a minuit heure du Pacifique (9h00 a Paris).
async function isPaused(model: string): Promise<boolean> {
  const res = await db('model_pause?model=eq.' + model + '&until=gt.' + encodeURIComponent(new Date().toISOString()) + '&select=model')
  return !!res && (await res.json()).length > 0
}
async function pauseUntilReset(model: string): Promise<void> {
  const [h, m, s] = new Date().toLocaleTimeString('en-GB', { timeZone: 'America/Los_Angeles', hour12: false }).split(':').map(Number)
  const until = new Date(Date.now() + (86400 - (h % 24) * 3600 - m * 60 - s + 60) * 1000).toISOString()
  await db('model_pause', { method: 'POST', body: JSON.stringify({ model, until }) }, 'resolution=merge-duplicates,return=minimal')
}

export interface Source { uri: string; title: string }
export interface SearchResult { text: string; sources: Source[]; model: string; trace: string[] }

// Recherche web. text = '' si tous les modeles echouent. sources = pages
// citees par Google (sert a retrouver la photo de l'article).
// La date du jour est toujours rappelee : sans elle, « dernieres 24 h » peut
// remonter de vieux articles.
// turn : numero de relance, pour commencer par l'autre Gemma d'une fois a l'autre.
export async function webSearch(request: string, mode: SearchMode, temperature = 0.4, budgetMs = 75000, turn = 0): Promise<SearchResult> {
  const now = new Date()
  const prompt = 'TODAY IS ' + now.toUTCString().slice(0, 16) + ' (' + now.toISOString().slice(11, 16) + ' UTC). Check the publication date of every source: a story whose key event is older than the requested period is NOT acceptable. Rely ONLY on the search results, never on memory, and NEVER change the date of an event to make it look recent. If a first query returns nothing recent, run several other queries (add the date, or names of major media) before giving up.' + NL + NL + request
  const trace: string[] = [], end = Date.now() + budgetMs
  const ask = async (model: string, ms: number): Promise<SearchResult | null> => {
    const t0 = Date.now()
    try {
      const res = await tfetch(geminiUrl(model), {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }], tools: [{ google_search: {} }], generationConfig: { temperature } }),
      }, ms)
      const secs = () => Math.round((Date.now() - t0) / 1000) + 's'
      if (!res.ok) {
        const quota = ((await res.text()).match(/"quotaId"\s*:\s*"([^"]+)"/) || [])[1] || ''
        trace.push(model + ' HTTP ' + res.status + ' ' + secs() + (quota ? ' ' + quota : ''))
        if (res.status === 429 && /PerDay/i.test(quota)) await pauseUntilReset(model)
        return null
      }
      const data = await res.json(), text = extractText(data)
      if (!text) { trace.push(model + ' vide ' + secs()); return null }
      const chunks = data?.candidates?.[0]?.groundingMetadata?.groundingChunks || []
      const sources = chunks.map((c: any) => ({ uri: String(c?.web?.uri || ''), title: String(c?.web?.title || '') })).filter((s: Source) => s.uri)
      trace.push(model + ' OK ' + secs())
      return { text, sources, model, trace }
    } catch (e) { trace.push(model + ' ' + Math.round((Date.now() - t0) / 1000) + 's ' + String(e).slice(0, 60)); return null }
  }
  if ((mode === 'scheduled' || turn >= 2) && !await isPaused(FLASH_LITE)) { const r = await ask(FLASH_LITE, 30000); if (r) return r }
  // Gemma : tout le temps restant pour repondre. En echec, on passe a l'AUTRE
  // modele apres une pause croissante, sans marteler.
  for (let i = 0; ; i++) {
    const pause = i * 8000
    // Un nouvel essai dispose d'au moins 70 s ; sinon, mieux vaut un relais.
    if (end - Date.now() - pause < (i ? 70000 : 25000)) break
    if (pause) await sleep(pause)
    const r = await ask(GEMMA[(turn + i) % 2], end - Date.now())
    if (r) return r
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

// Question sur des images (3.5 Flash-Lite les voit). '' si les modeles echouent.
export async function visionCall(prompt: string, images: { bytes: Uint8Array; mime: string }[]): Promise<string> {
  const b64 = (u: Uint8Array) => { let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s) }
  const body = JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }, ...images.map((m) => ({ inline_data: { mime_type: m.mime, data: b64(m.bytes) } }))] }], generationConfig: { temperature: 0.1, maxOutputTokens: 1024 } })
  for (const model of FORMAT_MODELS) {
    try {
      const res = await tfetch(geminiUrl(model), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body }, 20000)
      if (!res.ok) { console.warn('visionCall HTTP', res.status, model); await res.body?.cancel(); continue }
      const out = extractText(await res.json())
      if (out) return out
    } catch (e) { console.error('visionCall', model, String(e)) }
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
