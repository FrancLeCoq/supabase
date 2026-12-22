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
//    * night   20:30 UTC   🌙 Crypto Night (récap du jour)
//
//  Diffusion : EN d'abord -> " The Chicken Coop " Crypto Coop (1490),
//  La version FR est accessible via le bouton « Translate » du message.
//
//  Sécurité : header x-cron-secret == CRON_SECRET.
// ================================================================

import { formatCall } from '../_shared/ai.ts'
import { type Carry, closeJob, findStory, type Job, type Next, readCarry, relay, searchStep } from '../_shared/news.ts'
import { sendDraft } from '../_shared/publish.ts'

const NL = String.fromCharCode(10)

// -- Modèles ---------------------------------------------------
// Étape B (mise en forme / vérif / traduction) : quota large, pas de grounding.
// Mise en forme/traduction : Gemini 3.5 Flash-Lite, repli 3.1 Flash-Lite si quota.
const FORMAT_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite']

// -- Telegram : groupes & topics -------------------------------
const CRYPTO_THREAD_EN = 1490       // topic EN " Crypto Coop "

// -- Bandeaux (bucket public "assets") -------------------------
const IMG_BASE = 'https://mubqtnqulpyehkgubhnh.supabase.co/storage/v1/object/public/assets/'
const KIND_IMAGE: Record<string, string> = {
  morning: 'Crypto Morning.png',
  midday: 'Crypto Midday.png',
  evening: 'Crypto Evening.png',
  night: 'Crypto Night.png',
}
function imageUrlFor(kind: string): string {
  const f = KIND_IMAGE[kind]
  if (!f) return ''
  // URL STABLE (pas de cache-buster) : Telegram met l'image en cache et la
  // reutilise au lieu de la re-telecharger a chaque envoi.
  return IMG_BASE + encodeURIComponent(f)
}

// -- Réseau ----------------------------------------------------
async function tfetch(input: string, init: RequestInit = {}, ms = 10000): Promise<Response> {
  return await globalThis.fetch(input, { ...init, signal: AbortSignal.timeout(ms) })
}

function geminiUrl(model: string): string {
  const key = Deno.env.get('GEMINI_API_KEY') || ''
  return 'https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent?key=' + key
}

function extractText(data: any): string {
  const cand = data && data.candidates ? data.candidates[0] : null
  const parts = cand && cand.content && cand.content.parts ? cand.content.parts : []
  return parts.map((p: any) => (p && p.text) ? p.text : '').join('').trim()
}

// -- Recherche web : 2.5 Flash-Lite, repli Gemma (_shared/ai.ts) --

// -- Journal anti-doublon (daily_news_log) ---------------------
// sinceHours: fenêtre glissante (ex. 36h) pour l'anti-doublon ; sans argument,
// on garde la JOURNÉE civile (utilisé par le récap du soir).
async function fetchTodayTopics(sinceHours?: number): Promise<string[]> {
  const url = Deno.env.get('SUPABASE_URL')
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!url || !key) return []
  try {
    const filter = (sinceHours && sinceHours > 0)
      ? 'created_at=gte.' + encodeURIComponent(new Date(Date.now() - sinceHours * 3600 * 1000).toISOString())
      : 'day=eq.' + new Date().toISOString().slice(0, 10)
    const res = await tfetch(
      url + '/rest/v1/daily_news_log?' + filter + '&slot=in.(morning,midday,evening)&select=summary&order=created_at',
      { headers: { apikey: key, Authorization: 'Bearer ' + key } },
    )
    if (!res.ok) return []
    const rows = await res.json()
    return (Array.isArray(rows) ? rows : []).map((r: any) => String((r && r.summary) || '')).filter(Boolean)
  } catch { return [] }
}

async function logDailyTopic(slot: string, summary: string): Promise<void> {
  const url = Deno.env.get('SUPABASE_URL')
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!url || !key) return
  try {
    const today = new Date().toISOString().slice(0, 10)
    await tfetch(url + '/rest/v1/daily_news_log', {
      method: 'POST',
      headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify({ day: today, slot, summary }),
    })
  } catch { /* best-effort */ }
}

// Copie EN -> owner uniquement (pour coller sur X). Plus de CTA/lien dans le
// message lui-meme (le lien t.me dans un post X provoque un shadowban) : le
// lien se met desormais EN COMMENTAIRE via les commandes /x… du bot.
const OWNER_DM_ID = 6593812300
// Boutons sous la copie owner : 📋 Copier (copy_text natif, si <=256 car) +
// 📤 Publier sur X (ouvre X avec le texte deja pre-rempli).
function xShareKeyboard(fullText: string) {
  const xBtn = { text: '📤 Publier sur X', url: 'https://twitter.com/intent/tweet?text=' + encodeURIComponent(fullText) }
  const row = (fullText.length <= 256)
    ? [{ text: '📋 Copier', copy_text: { text: fullText } }, xBtn]
    : [xBtn]
  return { inline_keyboard: [row] }
}
// Copie owner en TEXTE seul + boutons (sans lien ; l'owner ajoute l'image).
async function dmOwnerCopy(token: string, enText: string): Promise<void> {
  try {
    await tfetch('https://api.telegram.org/bot' + token + '/sendMessage', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: OWNER_DM_ID, text: enText, disable_web_page_preview: true, reply_markup: xShareKeyboard(enText) }),
    })
  } catch (e) { console.error('dmOwnerCopy:', String(e)) }
}

// Marque l'ENVOI REEL (apres publication Telegram OK) pour le rapport 22h20.
async function markSent(jobKey: string): Promise<void> {
  const url = Deno.env.get('SUPABASE_URL')
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!url || !key) return
  try {
    const today = new Date().toISOString().slice(0, 10)
    await tfetch(url + '/rest/v1/automation_sent', {
      method: 'POST',
      headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({ day: today, job_key: jobKey }),
    })
  } catch { /* best-effort */ }
}
const KIND_JOB: Record<string, string> = { morning: 'franc-gm', midday: 'franc-crypto-midi', evening: 'franc-news', night: 'franc-crypto-night' }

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
function searchPromptNews(coveredToday: string[]): string {
  const dedup = coveredToday.length
    ? NL + 'ALREADY COVERED IN THE LAST 36 HOURS (below). Strongly PREFER a genuinely DIFFERENT SUBJECT (different event/company/institution, not the same one from another angle). You may revisit one of these subjects ONLY if there is a SIGNIFICANT, GENUINELY NEW development on it since it was covered — otherwise do NOT repeat it. Example: if an SEC/regulation story is listed, avoid more SEC/regulation news unless something genuinely new just happened.' + NL + coveredToday.map((s) => '- ' + s).join(NL) + NL
    : ''
  return [
    'You are a crypto news researcher for the $FRANC community.',
    'Use Google Search to find the SINGLE most impactful crypto news of the LAST 24 HOURS, from reputable crypto/finance outlets (major market moves, big regulation, ETFs, major hacks/security, big adoption or institutional moves, key macro affecting crypto). Judge by IMPORTANCE and IMPACT.',
    dedup,
    'Report the VERIFIED FACTS you found: what happened, key figures/names/dates, why it matters for crypto, and the outlet name(s). 4 to 7 short factual lines, no styling.',
    'If you truly cannot find any real crypto news, reply with exactly: NONE',
  ].join(NL)
}

// Evening / Night : la recherche est un plus. Apres 4 relances, on publie sans.
async function extraFacts(prompt: string, carry: Carry): Promise<{ facts: string; next?: Next }> {
  const step = await searchStep(prompt, 'scheduled', carry)
  if (step.next && step.next.carry.retry <= 4) return { facts: '', next: step.next }
  return { facts: step.found?.text || '' }
}

// Crypto Morning / Midday : format epure (accroche + explication). Le titre est
// deja dans le bandeau image de la rubrique.
async function generateNews(carry: Carry, job?: Job): Promise<{ ok: boolean; en: string; fr: string; logText: string; reason: string; next?: Next; job?: number; review?: boolean }> {
  const covered = await fetchTodayTopics(36)   // anti-doublon sur 36h glissantes
  const s = await findStory({ carry, job, photo: false, mode: 'scheduled', topic: 'crypto news', covered, prompt: searchPromptNews, extra: ['- Never say "moon", "pump", "buy" or "sell" as advice.'] })
  if (!s.ok) console.error('daily-crypto news:', s.trace.join(' / '))
  return { ok: s.ok, en: s.en, fr: s.fr, logText: s.logText, reason: s.reason, next: s.next, job: s.job, review: s.review }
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
function formatPromptEveningBlurb(facts: string): string {
  return [
    'You are a clear, reliable markets writer. Plain, natural language.',
    'Below are VERIFIED FACTS about today market and crypto mood (already researched):',
    '---', facts, '---',
    'Write a SHORT "laius": 2 to 4 sentences IN ENGLISH explaining, simply and clearly, why classic markets AND crypto are up or down today. Connect the two.',
    '',
    'HARD RULES:',
    '- 500 CHARACTERS MAXIMUM.',
    '- Plain text, no title, no hook, no bullet, no emoji. Begin directly with the explanation.',
    '- Base it ONLY on the facts above. NEVER invent numbers, names or events. Stay factual and NEUTRAL.',
    '- NO financial advice, never say "moon/pump/buy/sell".',
    '- If the facts say NONE or are empty, reply with exactly: NONE',
    '',
    'Output ONLY the laius text (or NONE), nothing else.',
  ].join(NL)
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
async function generateEvening(carry: Carry): Promise<{ ok: boolean; en: string; fr: string; reason: string; logText: string; next?: Next }> {
  const step = await extraFacts(searchPromptEveningMood(), carry)
  if (step.next) return { ok: false, en: '', fr: '', reason: 'evening: suite en relais', logText: '', next: step.next }
  const facts = step.facts
  const [stock, cryptoLines, fng] = await Promise.all([fetchStockLines(), fetchCryptoLines(), fetchFngPiece()])
  let blurbEn = ''
  if (facts && facts.toUpperCase().indexOf('NONE') !== 0) {
    const b = await formatCall(formatPromptEveningBlurb(facts))
    if (b && b.toUpperCase().indexOf('NONE') !== 0) blurbEn = b.trim()
  }
  if (!blurbEn && !stock.lines.length && !cryptoLines.length) return { ok: false, en: '', fr: '', reason: 'evening: ni laius ni donnees marche', logText: '' }
  const blurbFr = blurbEn ? await translatePiece(blurbEn) : ''
  const en = buildEvening('en', fng, cryptoLines, stock, blurbEn)
  const fr = buildEvening('fr', fng, cryptoLines, stock, blurbFr)
  return { ok: true, en, fr, reason: '', logText: blurbEn || 'Markets & crypto mood update this evening.' }
}

// == CRYPTO NIGHT (récap du jour) ==============================

function searchPromptMacro(): string {
  return [
    'You are a markets researcher. Use Google Search to find the SINGLE biggest market-moving MACRO or GEOPOLITICAL event of the LAST 24 HOURS (the Fed, interest rates, inflation, the US dollar, jobs, major geopolitics) that best explains today crypto/market action.',
    'Report the key facts in 1 to 3 short factual lines (what, where, why it moves markets). Name the country if relevant.',
    'If there is genuinely no major macro event, reply with exactly: NONE',
  ].join(NL)
}

function nightPrompt(lang: 'English' | 'French', topics: string[], macroFacts: string): string {
  const newsBlock = topics.length ? topics.map((n, i) => (i + 1) + '. ' + n).join(NL) : '(none)'
  const macro = (macroFacts && macroFacts.toUpperCase().indexOf('NONE') !== 0) ? macroFacts : '(none)'
  return [
    'You are a clear, reliable crypto editor. Write the end-of-day crypto recap IN ' + lang.toUpperCase() + ', for an international audience.',
    '',
    'A) Crypto stories $FRANC published today (chronological):',
    newsBlock,
    '',
    'B) Biggest macro / geopolitical event today (researched):',
    macro,
    '',
    'Produce a STRUCTURED recap using EXACTLY this marker format (nothing before, no title):',
    'SENTIMENT: <market mood in 2-4 words, e.g. "Risk-off">',
    'MOOD: <ONE short sentence explaining the mood>',
    'SECTION: <emoji> <short theme title> :: <bullet sentence> :: <bullet sentence> :: <bullet sentence>',
    'SECTION: <emoji> <short theme title> :: <bullet> :: <bullet>',
    '',
    'RULES:',
    '- GROUP the day stories into 2 to 4 thematic SECTION lines (e.g. a security incident, "Markets", "Macro"). Each SECTION = one emoji + a short title, then 2 to 3 short bullet sentences separated by " :: ".',
    '- Base everything ONLY on the material above (A and B). NEVER invent. If B is (none), do NOT add a Macro section.',
    '- Each bullet is ONE short factual sentence. No financial advice, never "moon/pump/buy/sell".',
    '- Keep the markers EXACTLY: "SENTIMENT:", "MOOD:", "SECTION:" and the " :: " separators. One SECTION per line.',
    '',
    'Output ONLY these marker lines.',
  ].join(NL)
}
type NightData = { sentiment: string; mood: string; sections: { emoji: string; title: string; bullets: string[] }[] }
function parseNight(s: string): NightData {
  const out: NightData = { sentiment: '', mood: '', sections: [] }
  for (const raw of (s || '').split(NL)) {
    const line = raw.trim()
    if (/^SENTIMENT\s*:/i.test(line)) out.sentiment = line.replace(/^SENTIMENT\s*:/i, '').trim()
    else if (/^MOOD\s*:/i.test(line)) out.mood = line.replace(/^MOOD\s*:/i, '').trim()
    else if (/^SECTION\s*:/i.test(line)) {
      const segs = line.replace(/^SECTION\s*:/i, '').split('::').map((x) => x.trim()).filter(Boolean)
      if (!segs.length) continue
      const head = segs[0]; const sp = head.indexOf(' ')
      const emoji = sp > 0 ? head.slice(0, sp) : '•'
      const title = sp > 0 ? head.slice(sp + 1).trim() : head
      if (title) out.sections.push({ emoji, title, bullets: segs.slice(1) })
    }
  }
  return out
}
const NIGHT_SEP = '—'.repeat(10)
function buildNight(lang: 'en' | 'fr', fng: { value: number; cls: string; emoji: string } | null, p: NightData): string {
  const fr = lang === 'fr'
  const L = fr
    ? { title: 'Crypto Night', sentiment: 'Sentiment du marché', fng: 'Indice Fear &amp; Greed', highlights: 'Points clés du jour', recap: "Voilà le récap crypto du jour. À demain !", cautious: 'Prudence' }
    : { title: 'Crypto Night', sentiment: 'Market Sentiment', fng: 'Fear &amp; Greed Index', highlights: "Today's Highlights", recap: "That's today's crypto recap. See you tomorrow!", cautious: 'Cautious' }
  const parts: string[] = ['🌙 <b>' + L.title + '</b>']
  parts.push('', '📈 <b>' + L.sentiment + '</b>')
  if (fng) parts.push(fng.emoji + ' ' + L.fng + ': ' + fng.value + '/100 (' + esc(fng.cls.toUpperCase()) + ')')
  if (p.sentiment || p.mood) {
    parts.push('', '⚠️ <b>' + esc(p.sentiment || L.cautious) + '</b>')
    if (p.mood) parts.push(esc(p.mood))
  }
  parts.push('', NIGHT_SEP, '📋 <b>' + L.highlights + '</b>')
  for (const sec of p.sections) parts.push('', esc(sec.emoji) + ' <b>' + esc(sec.title) + '</b>', ...sec.bullets.map((b) => '• ' + esc(b)))
  parts.push('', NIGHT_SEP, '🐔 <b>' + esc(L.recap) + '</b>')
  return parts.join(NL)
}
async function generateNight(carry: Carry): Promise<{ ok: boolean; en: string; fr: string; reason: string; logText: string; next?: Next }> {
  const step = await extraFacts(searchPromptMacro(), carry)
  if (step.next) return { ok: false, en: '', fr: '', reason: 'night: suite en relais', logText: '', next: step.next }
  const macroFacts = step.facts
  const [topics, fng] = await Promise.all([fetchTodayTopics(), fetchFngPiece()])
  const enStruct = await formatCall(nightPrompt('English', topics, macroFacts))   // séquentiel (évite les 429 en rafale)
  const frStruct = await formatCall(nightPrompt('French', topics, macroFacts))
  const enP = parseNight(enStruct)
  const frP = parseNight(frStruct)
  if (!enP.sections.length && !enP.mood) return { ok: false, en: '', fr: '', reason: 'night: structure vide (out=' + (enStruct || '').slice(0, 60) + ')', logText: '' }
  const en = buildNight('en', fng, enP)
  const fr = buildNight('fr', fng, frP.sections.length ? frP : enP)
  return { ok: true, en, fr, reason: '', logText: enP.mood || 'Crypto recap of the day.' }
}

// -- Traduction FR (3.5-flash-lite, repli 3.1) -----------------
// Vrai si `out` est une traduction PLAUSIBLE de `src` : ni vide, ni tronquée
// (< 40 %), ni un écho, ni SOUS-TRADUITE (trop de lignes restées identiques).
function translationLooksValid(src: string, out: string): boolean {
  if (!out) return false
  const norm = (s: string) => s.toLowerCase().replace(/[^a-zà-ÿ]/gi, '')
  const ns = norm(src), no = norm(out)
  if (no.length < ns.length * 0.4) return false
  const lines = src.split(NL).map((l) => l.trim()).filter((l) => norm(l).length >= 12)
  if (lines.length >= 3) {
    const outSet = new Set(out.split(NL).map((l) => l.trim()))
    let same = 0; for (const l of lines) if (outSet.has(l)) same++
    if (same / lines.length > 0.5) return false   // contenu resté en anglais
  }
  return true
}
// Traduction fiable : essaie chaque modèle (3.5-lite puis 3.1-lite) et renvoie la
// PREMIÈRE sortie réellement traduite ; à défaut, la meilleure disponible.
async function translateReliable(prompt: string, src: string, temperature = 0.3): Promise<string> {
  let best = ''
  for (let attempt = 0; attempt < 2; attempt++) {
    for (const model of FORMAT_MODELS) {
      try {
        const res = await tfetch(geminiUrl(model), {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { temperature, maxOutputTokens: 2048 } }),
        }, 25000)
        if (!res.ok) continue
        const out = extractText(await res.json())
        if (out && out.length > best.length) best = out
        if (translationLooksValid(src, out)) return out
      } catch (e) { console.error('translateReliable', model, String(e)) }
    }
    if (attempt === 0) await new Promise((r) => setTimeout(r, 7000))
  }
  return best
}
function esc(s: string): string { return (s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') }
function stripTags(s: string): string { return (s || '').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>') }
// Traduit un COURT texte (laius / puce) en français fiable ; renvoie la source si échec.
async function translatePiece(text: string): Promise<string> {
  if (!text) return ''
  const prompt = 'Translate this short text into natural, fluent French. Keep tickers ($X), numbers, %, prices and proper names unchanged. Translate EVERYTHING else. Output ONLY the French translation.' + NL + NL + text
  const out = await translateReliable(prompt, text, 0.3)
  return translationLooksValid(text, out) ? out : text
}

// -- Telegram --------------------------------------------------
// ── Bascule de langue PRÉ-ENREGISTRÉE (bouton 🇬🇧/🇫🇷 instantané) ──
const NLANG_BTN = { inline_keyboard: [[{ text: 'Translate in French 🇫🇷', callback_data: 'nlang:fr' }]] }
async function storeI18n(chatId: number, messageId: number, en: string, fr: string, html = false): Promise<void> {
  const url = Deno.env.get('SUPABASE_URL'); const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!url || !key || !messageId) return
  try {
    await tfetch(url + '/rest/v1/news_i18n', {
      method: 'POST',
      headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({ chat_id: chatId, message_id: messageId, en, fr, html }),
    })
  } catch (e) { console.error('storeI18n', String(e)) }
}
// Poste dans la langue par défaut du groupe + bouton, et pré-enregistre les DEUX
// versions pour la bascule instantanée. imgUrl='' -> message texte. html=true ->
// parse_mode HTML (gras) + mémorisé pour que la bascule FR reste en gras.
async function postI18n(token: string, chatId: number, threadId: number, imgUrl: string, defaultLang: 'en' | 'fr', en: string, fr: string, html = false): Promise<void> {
  const text = (defaultLang === 'fr') ? fr : en
  const base: any = { chat_id: chatId, disable_web_page_preview: true, reply_markup: NLANG_BTN }
  if (html) base.parse_mode = 'HTML'
  if (threadId) base.message_thread_id = threadId
  let messageId = 0
  if (imgUrl) {
    try { const r = await tfetch('https://api.telegram.org/bot' + token + '/sendPhoto', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...base, photo: imgUrl, caption: text }) }); const d = await r.json(); if (d && d.ok) messageId = Number(d.result?.message_id) || 0 } catch (e) { console.error('postI18n photo', String(e)) }
  }
  if (!messageId) {
    try { const r = await tfetch('https://api.telegram.org/bot' + token + '/sendMessage', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...base, text }) }); const d = await r.json(); if (d && d.ok) messageId = Number(d.result?.message_id) || 0 } catch (e) { console.error('postI18n text', String(e)) }
  }
  await storeI18n(chatId, messageId, en, fr, html)
}

// -- Point d'entrée --------------------------------------------
Deno.serve(async (req: Request) => {
  const secret = Deno.env.get('CRON_SECRET')
  if (!secret || req.headers.get('x-cron-secret') !== secret) return new Response('forbidden', { status: 403 })

  const geminiKey = Deno.env.get('GEMINI_API_KEY')
  const botToken = Deno.env.get('BOT_TOKEN')
  const chatId = Number(Deno.env.get('FACT_CHAT_ID') ?? '-1003842240104')
  if (!geminiKey || !botToken) return new Response('missing config', { status: 500 })

  let kind: 'morning' | 'midday' | 'evening' | 'night' = 'morning'
  let dryRun = false
  let carry = readCarry(null)
  let ownerOnly = false   // n'envoie QUE la copie owner (pour X), sans poster dans les groupes
  try {
    const body = await req.json()
    if (body && (body.kind === 'midday' || body.kind === 'midi')) kind = 'midday'
    else if (body && body.kind === 'evening') kind = 'evening'
    else if (body && body.kind === 'night') kind = 'night'
    else if (body && (body.kind === 'morning' || body.kind === 'gm')) kind = 'morning'
    if (body && body.dryRun === true) dryRun = true
    carry = readCarry(body?.carry)
    if (body && body.ownerOnly === true) ownerOnly = true
  } catch { /* corps vide -> morning */ }

  const gen = () => (kind === 'night')
    ? generateNight(carry)
    : (kind === 'evening') ? generateEvening(carry) : generateNews(carry, dryRun ? undefined : { fn: 'daily-crypto', body: { kind, ownerOnly } })

  if (dryRun) {
    const r: any = await gen()
    const en = r.en || r.text || ''
    return new Response(JSON.stringify({ kind, ok: r.ok, reason: r.reason, length: en.length, en, fr: r.fr }, null, 2),
      { status: 200, headers: { 'Content-Type': 'application/json' } })
  }

  const bg = (async () => {
    try {
      const result: any = await gen()
      if (!result.ok) { console.error('daily-crypto[' + kind + '] échec:', result.reason); if (result.next) await relay('daily-crypto', { kind, ownerOnly }, result.next); return }
      // Toutes les rubriques (morning / midday / evening / night) = format
      // STRUCTURÉ HTML (EN + FR déjà construits, jamais de balise traduite).
      const structured = true
      const en = result.en, frText = result.fr
      // Mode "ownerOnly" : uniquement la copie owner (pour X), AUCUN post groupe.
      if (ownerOnly) { await dmOwnerCopy(botToken, stripTags(en)); console.log('daily-crypto[' + kind + '] ownerOnly envoyé'); return }
      const imgUrl = imageUrlFor(kind)
      if (!await closeJob(result.job)) return   // deja publie par une autre execution
      if (result.review) {
        await sendDraft(botToken, { en, fr: frText, threadId: CRYPTO_THREAD_EN, photo: { url: imgUrl }, logSlot: kind, logText: result.logText, label: '⚠️ Crypto — aucun article retrouvé, à toi de valider' })
        return
      }
      // EN (défaut) -> The Chicken Coop, Crypto Coop — bouton 🇬🇧/🇫🇷 pré-enregistré.
      await postI18n(botToken, chatId, CRYPTO_THREAD_EN, imgUrl, 'en', en, frText, structured)
      // Le soir on ne journalise QUE le laius (repris par le recap Night).
      if (kind !== 'night') await logDailyTopic(kind, result.logText || stripTags(en))
      // Copie EN -> owner (pour X) pour le Crypto Evening (18h55) ET le Crypto Night (20h45).
      if (kind === 'evening' || kind === 'night') await dmOwnerCopy(botToken, stripTags(en))
      await markSent(KIND_JOB[kind] || ('crypto-' + kind))
      console.log('daily-crypto[' + kind + '] posté:', (result.logText || stripTags(en)).slice(0, 80))
    } catch (e) { console.error('daily-crypto[' + kind + '] bg exception:', String(e)) }
  })()
  ;(globalThis as any).EdgeRuntime?.waitUntil?.(bg)
  return new Response('accepted', { status: 202 })
})
