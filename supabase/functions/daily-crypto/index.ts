// ================================================================
//  daily-crypto - briefs crypto de Francis le coq (Telegram).
//
//  Brique ISOLÉE issue du découpage de " daily-fact ". Si elle plante,
//  le reste (World, Hot, Q&A du bot, jeux...) continue de tourner.
//
//  PIPELINE EN 2 TEMPS (optimise les quotas gratuits Gemini) :
//    A) RECHERCHE grounded (Google Search) - modèle 2.5 (quota 20 RPD) :
//         crypto -> gemini-2.5-flash-lite  (repli Gemma)
//       Rôle : trouver la meilleure actu et en extraire les FAITS vérifiés.
//    B) MISE EN FORME + vérif critères - gemini-3.5-flash-lite (repli 3.1) :
//       Rôle : rédiger le message final (template + limite de caractères)
//       à partir des faits de l'étape A. Pas de grounding ici.
//
//  Créneaux (pg_cron, corps {"kind":"..."}):
//    * morning 05:00 UTC   ⏰ Crypto Morning
//    * midday  12:00 UTC   🌞 Crypto Midday
//    * evening 19:00 UTC   🌆 Crypto Evening
//
//  Diffusion : EN d'abord -> " The Chicken Coop " Crypto Coop (1490),
//  La version FR est accessible via le bouton « Translate » du message.
//
//  Sécurité : header x-cron-secret == CRON_SECRET.
// ================================================================

import { esc, formatCall, isNone, proofread, stripTags } from '../_shared/ai.ts'
import { focusOn, off } from '../_shared/feeds.ts'
import { type Carry, closeJob, findStory, type Job, type Next, published, readCarry, relay, searchStep } from '../_shared/news.ts'
import { logTopic, markSent, type Photo, sendDraft } from '../_shared/publish.ts'
import type { Tag } from '../_shared/photo-title.ts'
import { publishNews } from '../_shared/social.ts'
import { size } from '../_shared/threads.ts'

const NL = String.fromCharCode(10)

// -- Telegram : groupes & topics -------------------------------
const CRYPTO_THREAD_EN = 1490       // topic EN " Crypto Coop "

// -- Réseau ----------------------------------------------------
async function tfetch(input: string, init: RequestInit = {}, ms = 10000): Promise<Response> {
  return await globalThis.fetch(input, { ...init, signal: AbortSignal.timeout(ms) })
}

// Cles du rapport quotidien.
const KIND_JOB: Record<string, string> = { morning: 'franc-gm', midday: 'franc-crypto-midi', evening: 'franc-news' }

// Émoticône associée à l'état de l'indice (classification alternative.me).
const FNG_EMOJI: Record<string, string> = {
  'Extreme Fear': '😱',
  'Fear': '😨',
  'Neutral': '😐',
  'Greed': '🤑',
  'Extreme Greed': '🤩',
}
// Ligne prête à afficher pour le Crypto Evening : "Fear & Greed Index: 36 (Fear 😨)".
// L'état de l'indice est mis entre parenthèses à côté du chiffre, avec sa petite
// émoticône associée. '' si l'API est indisponible (on omet alors la ligne).
async function fetchFngPiece(): Promise<{ value: number; cls: string; emoji: string } | null> {
  try {
    const res = await tfetch('https://api.alternative.me/fng/?limit=1')
    if (!res.ok) return null
    const d = await res.json()
    const row = d && d.data ? d.data[0] : null
    const v = Number(row && row.value)
    const cls = String((row && row.value_classification) || '').trim()
    if (!isFinite(v) || !cls) return null
    return { value: v, cls, emoji: FNG_EMOJI[cls] || '😐' }
  } catch { return null }
}

// == ACTU CRYPTO (morning / midday / evening) ==================
const CRYPTO_BRIEF = 'the most impactful crypto news of the last 24 hours (big regulation, ETFs, major hacks, big adoption or institutional moves, major market moves, key macro affecting crypto). Never a price prediction, a small token or a promotion.'
function searchPromptNews(): string {
  return [
    'You are a crypto news researcher for the $FRANC community.',
    'Use Google Search to find the SINGLE most impactful crypto news of the LAST 24 HOURS, from reputable crypto/finance outlets (major market moves, big regulation, ETFs, major hacks/security, big adoption or institutional moves, key macro affecting crypto). Judge by IMPORTANCE and IMPACT.',
    'Report the VERIFIED FACTS you found: what happened, key figures/names/dates, why it matters for crypto, and the outlet name(s). 4 to 7 short factual lines, no styling.',
    'If you truly cannot find any real crypto news, reply with exactly: NONE',
  ].join(NL)
}

// Evening : la recherche est un plus. Apres 4 relances, on publie sans.
async function extraFacts(prompt: string, carry: Carry): Promise<{ facts: string; next?: Next }> {
  const step = await searchStep(prompt, 'scheduled', carry)
  if (step.next && step.next.carry.retry <= 4) return { facts: '', next: step.next }
  return { facts: step.found?.text || '' }
}

// Crypto Morning / Midday : accroche + explication, et la photo de l'actu avec son titre, comme le World Roost.
// Aucune photo convaincante : le texte part seul.
async function generateNews(carry: Carry, job?: Job): Promise<{ ok: boolean; en: string; fr: string; logText: string; reason: string; photo: Photo; tag: Tag; credit: string; imageUrl: string; trace: string[]; next?: Next; job?: number; review?: boolean }> {
  const s = await findStory({ carry, job, mode: 'scheduled', topic: 'crypto news', covered: await published('news'), prompt: searchPromptNews(), press: { beat: 'crypto', brief: CRYPTO_BRIEF, focus: await focusOn('crypto') }, extra: ['- Never say "moon", "pump", "buy" or "sell" as advice.'] })
  if (!s.ok) console.error('daily-crypto news:', s.trace.join(' / '))
  return { ok: s.ok, en: s.en, fr: s.fr, logText: s.logText, reason: s.reason, photo: s.picture, tag: s.tag, credit: s.picture?.credit || '', imageUrl: s.picture?.url || '', trace: s.trace, next: s.next, job: s.job, review: s.review }
}

// == CRYPTO EVENING (laius marches + crypto, puis % en direct) ==
// Les POURCENTAGES viennent directement des APIs (Yahoo / CoinGecko) et
// sont formates en dur : jamais generes par l'IA (zero hallucination sur
// les chiffres). Seul le "laius" (le pourquoi) passe par l'IA grounded.

// Signe + couleur pour un pourcentage (ex. +0.8% -> "🟢 +0.8%").
function fmtPct(p: number): string {
  const s = (p >= 0 ? '+' : '') + p.toFixed(1) + '%'
  return (p >= 0 ? '🟢 ' : '🔴 ') + s
}

// -- Grandes places boursieres mondiales (Yahoo Finance) --------
interface IdxDef { sym: string; label: string; flag: string }
const STOCK_INDICES: IdxDef[] = [
  { sym: '%5EGSPC', label: 'S&P 500', flag: '🇺🇸' },        // Wall Street (NYSE)
  { sym: '%5EIXIC', label: 'Nasdaq', flag: '🇺🇸' },         // Nasdaq
  { sym: '%5ESTOXX50E', label: 'Euro Stoxx 50', flag: '🇪🇺' }, // Euronext / zone euro
  { sym: '%5EN225', label: 'Nikkei 225', flag: '🇯🇵' },     // Tokyo
  { sym: '000001.SS', label: 'Shanghai', flag: '🇨🇳' },     // Shanghai
  { sym: '%5EFCHI', label: 'CAC 40', flag: '🇫🇷' },         // Paris
]
async function fetchIndexPct(def: IdxDef): Promise<string | null> {
  try {
    const url = 'https://query1.finance.yahoo.com/v8/finance/chart/' + def.sym + '?range=1d&interval=1d'
    const res = await tfetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } }, 8000)
    if (!res.ok) return null
    const d = await res.json()
    const meta = (d && d.chart && d.chart.result && d.chart.result[0]) ? d.chart.result[0].meta : null
    if (!meta) return null
    const price = Number(meta.regularMarketPrice)
    const prev = Number(meta.chartPreviousClose ?? meta.previousClose)
    if (!isFinite(price) || !isFinite(prev) || prev === 0) return null
    return def.flag + ' ' + def.label + ' ' + fmtPct((price - prev) / prev * 100)
  } catch { return null }
}
async function fetchStockLines(): Promise<{ lines: string[]; weekend: boolean }> {
  const rows = await Promise.all(STOCK_INDICES.map(fetchIndexPct))
  const lines = rows.filter((x): x is string => Boolean(x))
  const wd = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Paris', weekday: 'short' }).format(new Date())
  const weekend = (wd === 'Sat' || wd === 'Sun')
  return { lines, weekend }
}

// -- Liste FIXE de 6 cryptos (CoinGecko, variation 24h) ---------
// Liste choisie a la main (pas le top marketcap) pour EXCLURE les
// stablecoins, dont la variation ~0% ne fait pas serieux. "GRAM" =
// libelle demande par le owner, donnees = Toncoin (the-open-network).
interface CoinDef { id: string; sym: string }
const CRYPTO_LIST: CoinDef[] = [
  { id: 'bitcoin', sym: 'BTC' },
  { id: 'ethereum', sym: 'ETH' },
  { id: 'binancecoin', sym: 'BNB' },
  { id: 'ripple', sym: 'XRP' },
  { id: 'solana', sym: 'SOL' },
  { id: 'the-open-network', sym: 'GRAM' },
]
async function fetchCryptoLines(): Promise<string[]> {
  // Clé CoinGecko + retry : sans clé le endpoint était rate-limité (429) et le
  // Top 6 disparaissait silencieusement du Crypto Evening.
  const key = Deno.env.get('COINGECKO_API_KEY')
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (key) headers['x-cg-demo-api-key'] = key
  const ids = CRYPTO_LIST.map((c) => c.id).join(',')
  const url = 'https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&ids=' + ids + '&price_change_percentage=24h'
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await tfetch(url, { headers }, 12000)
      if (res.status === 429) { await new Promise((r) => setTimeout(r, 1500)); continue }
      if (!res.ok) { await new Promise((r) => setTimeout(r, 800)); continue }
      const rows = await res.json()
      if (!Array.isArray(rows) || !rows.length) continue
      const pctById: Record<string, number> = {}
      for (const r of rows) { if (r && r.id) pctById[String(r.id)] = Number(r.price_change_percentage_24h) }
      // On garde NOTRE ordre (BTC, ETH, BNB, XRP, SOL, GRAM) et on saute
      // proprement toute crypto dont la variation n'a pas ete recuperee.
      const lines = CRYPTO_LIST.map((c) => {
        const p = pctById[c.id]
        if (!isFinite(p)) return ''
        return '• ' + c.sym + ' ' + fmtPct(p)
      }).filter(Boolean)
      if (lines.length) return lines
    } catch { await new Promise((r) => setTimeout(r, 800)) }
  }
  return []
}

// -- Laius du soir : POURQUOI ca monte/baisse (grounded) --------
function searchPromptEveningMood(): string {
  return [
    'You are a markets analyst. Use Google Search to explain the mood of financial markets and crypto over the LAST 24 HOURS.',
    'Cover BOTH: (1) traditional markets (major stock indices in the US, Europe and Asia) and (2) crypto (Bitcoin, Ethereum and the overall crypto market).',
    'Explain WHY they are up or down today: name the CONCRETE drivers (the Fed / interest rates, inflation data, jobs, earnings season, a major geopolitical event, ETF flows, a big crypto-specific event, etc.).',
    'Report the VERIFIED FACTS in 3 to 6 short factual lines, naming the drivers and the direction of the moves. No styling.',
    'If you truly cannot tell, reply with exactly: NONE',
  ].join(NL)
}
// Apercu du marche : ~100 caracteres. TOTAL = plafond de tout le message.
const SNAP_MAX = 100, TOTAL_MAX = 480
interface Snap { en: string; fr: string; short: string }
// Garde le texte s'il tient, sinon coupe a la derniere phrase ou au dernier mot.
function fit(text: string, max: number): string {
  if (max < 25 || !text) return ''
  if (text.length <= max) return text
  const cut = text.slice(0, max - 1), end = cut.lastIndexOf('. ') + 1
  return end > 25 ? cut.slice(0, end) : cut.replace(/[\s,;:]+\S*$/, '') + '…'
}
// short : version francaise pour Threads. max.short : place restante, car les emojis comptent plus cher.
async function writeSnapshot(facts: string, max: { en: number; fr: number; short: number }): Promise<Snap> {
  const prompt = [
    'You are a clear, reliable markets writer. Plain, natural language.',
    'VERIFIED FACTS about today\'s markets and crypto:', '---', facts, '---',
    'Sum up in ONE short complete sentence why markets AND crypto moved today (main driver only).',
    'Write it three times:',
    'EN: <English, ' + max.en + ' characters MAXIMUM>',
    'FR: <natural French, ' + max.fr + ' characters MAXIMUM>',
    'SHORT: <natural French, ultra short, ' + max.short + ' characters MAXIMUM>',
    '',
    'RULES: count the characters, the limits are strict. No title, no emoji. ONLY the facts above, never invent. Neutral, no financial advice. If the facts are empty, reply NONE.',
    'Output ONLY the three lines.',
  ].join(NL)
  // Chaque version garde son meilleur essai : trop longue, elle est redemandee plus courte plutot que coupee avant la fin.
  const best: Snap = { en: '', fr: '', short: '' }, keys = ['en', 'fr', 'short'] as const
  let note = ''
  for (let i = 0; i < 3; i++) {
    const out = await formatCall(prompt + note)
    for (const k of keys) {
      const got = (out.match(new RegExp('^\\W*' + k.toUpperCase() + '\\W*:\\s*(.+)$', 'm'))?.[1] || '').replace(/\*+/g, '').trim()
      if (got && (!best[k] || (best[k].length > max[k] && got.length < best[k].length))) best[k] = got
    }
    const long = keys.filter((k) => best[k].length > max[k])
    if (isNone(out) || (keys.every((k) => best[k]) && !long.length)) break
    note = NL + 'Your last attempt was too long: ' + long.map((k) => k.toUpperCase() + ' "' + best[k] + '" has ' + best[k].length + ' characters, the limit is ' + max[k]).join(' ; ') + '. Drop the least important idea and keep a complete sentence well under the limit.'
  }
  const [en, fr, short] = await proofread([best.en, best.fr, best.short])
  return { en: fit(en, max.en), fr: fit(fr, max.fr), short: fit(short, max.short) }
}

// Assemble le Crypto Evening (HTML) dans une langue donnée. Données (Top 6,
// indices, valeur F&G) = langue-neutre ; seuls les libellés + le laius changent.
function buildEvening(lang: 'en' | 'fr', fng: { value: number; cls: string; emoji: string } | null,
  cryptoLines: string[], stock: { lines: string[]; weekend: boolean }, blurb: string): string {
  const fr = lang === 'fr'
  const L = fr ? {
    title: 'Crypto Evening', top6: 'Top 6 Cryptos (24h)', markets: 'Marchés mondiaux',
    when: stock.weekend ? 'clôture de vendredi' : 'en temps réel', snap: 'Aperçu du marché', fng: 'Indice Fear &amp; Greed',
  } : {
    title: 'Crypto Evening', top6: 'Top 6 Cryptos (24h)', markets: 'Global Markets',
    when: stock.weekend ? 'Friday close' : 'right now', snap: 'Market Snapshot', fng: 'Fear &amp; Greed Index',
  }
  const parts: string[] = ['🏙️ <b>' + L.title + '</b>']
  if (fng) parts.push('', fng.emoji + ' <b>' + L.fng + ': ' + fng.value + ' — ' + esc(fng.cls) + '</b>')
  if (cryptoLines.length) parts.push('', '🪙 <b>' + L.top6 + '</b>', ...cryptoLines)
  if (stock.lines.length) parts.push('', '📈 <b>' + L.markets + '</b> <i>(' + L.when + ')</i>', ...stock.lines)
  if (blurb) parts.push('', '📊 <b>' + L.snap + '</b>', esc(blurb))
  return parts.join(NL)
}
// Etat de l'indice, en francais pour les reseaux.
const FNG_FR: Record<string, string> = { 'Extreme Fear': 'Peur extrême', 'Fear': 'Peur', 'Neutral': 'Neutre', 'Greed': 'Avidité', 'Extreme Greed': 'Avidité extrême' }
// Version X, en francais : accroche, une crypto par ligne, puis la phrase du marche.
function eveningX(fng: { value: number; cls: string } | null, cryptoLines: string[], snap: string): string {
  return ['🏙️ Crypto Evening' + (fng ? ' : indice Fear &amp; Greed à ' + fng.value + ' (' + esc(fng.cls) + ').' : ''),
    cryptoLines.map((l) => l.replace(/^• (\S+) \S+ (?=[+-]?\d)/, '$1 ')).join(NL), esc(snap)].filter(Boolean).join(NL + NL)
}
async function generateEvening(carry: Carry): Promise<{ ok: boolean; en: string; fr: string; social?: string; threads?: string; x?: string; reason: string; logText: string; next?: Next }> {
  const step = await extraFacts(searchPromptEveningMood(), carry)
  if (step.next) return { ok: false, en: '', fr: '', reason: 'evening: suite en relais', logText: '', next: step.next }
  const facts = step.facts
  const [stock, cryptoLines, fng] = await Promise.all([fetchStockLines(), fetchCryptoLines(), fetchFngPiece()])
  if (!stock.lines.length && !cryptoLines.length) return { ok: false, en: '', fr: '', reason: 'evening: aucune donnee de marche', logText: '' }
  const build = (lang: 'en' | 'fr', snap: string) => buildEvening(lang, fng, cryptoLines, stock, snap)
  const fngFr = fng && { ...fng, cls: FNG_FR[fng.cls] || fng.cls }
  const social = (snap: string) => buildEvening('fr', fngFr, cryptoLines, stock, snap)
  // Place restante = 480 - (partie fixe + titre de l'apercu).
  const room = (html: string, count = (t: string) => t.length) => Math.min(SNAP_MAX, TOTAL_MAX - count(stripTags(html)) + 1)
  const snap = isNone(facts) ? { en: '', fr: '', short: '' }
    : await writeSnapshot(facts, { en: room(build('en', '.')), fr: room(build('fr', '.')), short: room(social('.'), size) })
  return { ok: true, en: build('en', snap.en), fr: build('fr', snap.fr), social: social(snap.fr), threads: social(snap.short), x: eveningX(fngFr, cryptoLines, snap.fr), reason: '', logText: snap.en || 'Markets & crypto mood update this evening.' }
}

// -- Point d'entrée --------------------------------------------
Deno.serve(async (req: Request) => {
  const secret = Deno.env.get('CRON_SECRET')
  if (!secret || req.headers.get('x-cron-secret') !== secret) return new Response('forbidden', { status: 403 })

  const geminiKey = Deno.env.get('GEMINI_API_KEY')
  const botToken = Deno.env.get('BOT_TOKEN')
  if (!geminiKey || !botToken) return new Response('missing config', { status: 500 })

  let kind: 'morning' | 'midday' | 'evening' = 'morning'
  let dryRun = false
  let carry = readCarry(null)
  try {
    const body = await req.json()
    if (body && (body.kind === 'midday' || body.kind === 'midi')) kind = 'midday'
    else if (body && body.kind === 'evening') kind = 'evening'
    else if (body && (body.kind === 'morning' || body.kind === 'gm')) kind = 'morning'
    if (body && body.dryRun === true) dryRun = true
    carry = readCarry(body?.carry)
  } catch { /* corps vide -> morning */ }

  const gen = () => kind === 'evening' ? generateEvening(carry) : generateNews(carry, dryRun ? undefined : { fn: 'daily-crypto', body: { kind } })

  if (dryRun) {
    const r: any = await gen()
    const en = r.en || r.text || ''
    return new Response(JSON.stringify({ kind, ok: r.ok, reason: r.reason, length: en.length, en, fr: r.fr, tag: r.tag, imageUrl: r.imageUrl, trace: r.trace, social: r.social, threads: r.threads, x: r.x }, null, 2),
      { status: 200, headers: { 'Content-Type': 'application/json' } })
  }

  // /stop : une recherche deja commencee s'arrete aussi.
  if (await off('crypto')) { await closeJob(carry.job); return new Response('stopped') }
  const bg = (async () => {
    try {
      const result: any = await gen()
      if (!result.ok) { console.error('daily-crypto[' + kind + '] échec:', result.reason); if (result.next) await relay('daily-crypto', { kind }, result.next); return }
      const en = result.en, frText = result.fr
      if (!await closeJob(result.job)) return   // deja publie par une autre execution
      if (result.review) {
        await sendDraft(botToken, { en, fr: frText, threadId: CRYPTO_THREAD_EN, photo: result.photo, tag: result.tag, logSlot: kind, logText: result.logText, label: '⚠️ Crypto — aucun article retrouvé, à toi de valider' })
        return
      }
      // EN (défaut) -> The Chicken Coop, Crypto Coop — bouton 🇬🇧/🇫🇷 pré-enregistré.
      if (!await publishNews(botToken, 'crypto', { threadId: CRYPTO_THREAD_EN, photo: result.photo || null, tag: result.tag, credit: result.credit, en, fr: frText }, { fr: result.social, x: result.x, threads: result.threads })) { console.error('daily-crypto[' + kind + '] envoi Telegram refuse, ou rubrique arretee'); return }
      await logTopic(kind, result.logText || stripTags(en), result.imageUrl, result.credit)
      await markSent(KIND_JOB[kind] || ('crypto-' + kind))
      console.log('daily-crypto[' + kind + '] posté:', (result.logText || stripTags(en)).slice(0, 80), 'photo:', !!result.photo, (result.trace || []).join(' / '))
    } catch (e) { console.error('daily-crypto[' + kind + '] bg exception:', String(e)) }
  })()
  ;(globalThis as any).EdgeRuntime?.waitUntil?.(bg)
  return new Response('accepted', { status: 202 })
})
