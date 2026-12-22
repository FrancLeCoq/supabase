// ================================================================
//  breaking-news — actu a la demande (/f1 /motogp /worldroost
//  /frenchcoop /crypto + sujet) et annonce prete pour X (/x + sujet).
//
//  Recherche (Gemma, repli Gemini 2.5 Flash-Lite) -> redaction EN + FR ->
//  photo de l'article -> apercu envoye au owner, qui publie avec image,
//  sans image sur tous les canaux (Telegram, Threads, X, Facebook), ou annule (boutons pd:* geres par bot-handler).
//  Rien trouve en ligne -> le sujet est presente comme une rumeur.
//
//  Securite : header x-cron-secret == CRON_SECRET.
// ================================================================
import { esc, formatCall, isNone, type SearchResult, writeNews } from '../_shared/ai.ts'
import { checkSources } from '../_shared/article-image.ts'
import { type Carry, closeJob, readCarry, relay, searchStep } from '../_shared/news.ts'
import { dmOwner, sendDraft, xRow, withCredit } from '../_shared/publish.ts'

const NL = String.fromCharCode(10)
// logSlot : memes journaux que les actus programmees (pas de doublon ensuite).
const CAT: Record<string, { label: string; topic: string; threadId: number; logSlot: string; home?: 'fr' }> = {
  f1: { label: '🏎️ F1', topic: 'Formula 1 news', threadId: 1631, logSlot: 'racing_f1_news' },
  motogp: { label: '🏍️ MotoGP', topic: 'MotoGP news', threadId: 2259, logSlot: 'racing_gp_news' },
  worldroost: { label: '🌍 World Roost', topic: 'world news', threadId: 1489, logSlot: 'wr_demand' },
  frenchcoop: { label: '🇫🇷 French Coop', topic: 'French / European news', threadId: 2290, logSlot: 'fr_demand', home: 'fr' },
  crypto: { label: '⚡ Crypto', topic: 'crypto news', threadId: 1490, logSlot: 'morning' },
}

function searchPrompt(label: string, subject: string): string {
  return [
    'You are a news researcher. Use Google Search to VERIFY and ENRICH the following ' + label + ' topic provided by an editor.',
    'TOPIC: "' + subject + '"',
    'Report the VERIFIED FACTS you can actually find (who/what/when/where, key figures, and the outlet/source names). 3 to 6 short factual lines, no styling.',
    'If you genuinely find NOTHING credible online about it, reply with exactly: NONE',
  ].join(NL)
}

function xPrompt(subject: string, facts: string): string {
  const hasFacts = !isNone(facts)
  return [
    'You write for the $FRANC community memecoin on X (Twitter). Plain, natural language: no rooster talk, no animal puns. Write ONE ready-to-post X announcement about this news from our universe.',
    '',
    'ANNOUNCEMENT TOPIC (from the owner):',
    subject,
    '',
    'CONTEXT FOUND ONLINE:',
    '---', hasFacts ? facts : '(nothing extra found — rely on the topic above)', '---',
    '',
    'RULES:',
    '- ONE single post, 280 CHARACTERS MAXIMUM (hard limit).',
    '- Punchy and engaging. English.',
    '- 1 to 3 relevant hashtags at the end (e.g. #FRANC #Solana #crypto). Keep $FRANC if relevant.',
    '- A couple of emojis max. NO markdown.',
    '- NEVER include a link or any URL, and never mention one (no "link in replies", no "link in bio").',
    '- Base it on the topic; do not invent hard facts (numbers, dates) that are not given.',
    '',
    'Output ONLY the X post text, nothing else.',
  ].join(NL)
}

async function runX(token: string, subject: string, facts: string): Promise<void> {
  const post = await formatCall(xPrompt(subject, facts))
  if (isNone(post)) { await dmOwner(token, '📤 X — impossible de rédiger. Réessaie avec un sujet plus précis.'); return }
  const fr = await formatCall(['Translate this social media post into natural French. Keep the emojis, hashtags, $tickers, figures and line breaks. No markdown, no URL, 450 characters maximum.', 'Output ONLY the French text.', '', post].join(NL))
  if (isNone(fr)) {   // pas de version francaise : texte pour X seulement
    await dmOwner(token, '📤 Annonce prête pour X' + NL + NL + post, [xRow(post)])
    return
  }
  // General de The Chicken Coop (threadId 0) ; Threads et X en anglais, Facebook en francais.
  await sendDraft(token, { en: esc(post), fr: esc(fr.trim()), threadId: 0, photo: null, xText: post, label: '📤 Annonce X', textOnly: true, everywhere: true })
}
async function prepare(category: string, subject: string, found: SearchResult) {
  const cat = CAT[category]
  const confirmed = !isNone(found.text)
  const news = await writeNews(cat.topic,
    (confirmed ? found.text : '(no online confirmation found)') + NL + "EDITOR'S TOPIC: " + subject,
    [confirmed ? '- Cover the editor\'s topic, using the verified facts.'
      : '- Nothing is confirmed online: HEAD must clearly say it is an unconfirmed rumour. Cite the source if the editor gives one. Add nothing else.'])
  const picture = news && confirmed ? (await checkSources(found, news)).picture : null
  if (news) { news.en = withCredit(news.en, picture?.credit); news.fr = withCredit(news.fr, picture?.credit) }
  return { cat, news, picture, trace: found.trace }
}
async function run(token: string, category: string, subject: string, carry: Carry): Promise<void> {
  const step = await searchStep(searchPrompt(CAT[category]?.topic || 'news', subject), 'demand', carry, { fn: 'breaking-news', body: { category, subject } })
  if (!step.found) {
    console.log('breaking[' + category + ']', step.trace.join(' / '))
    const next = step.next
    if (next && await relay('breaking-news', { category, subject }, next)) {
      if (next.waitMs && next.carry.retry === 1 && !next.carry.wait) await dmOwner(token, '⏳ Les modèles de recherche sont saturés, je continue d\'essayer.')
    } else await dmOwner(token, '🚨 Recherche indisponible pour le moment. Réessaie plus tard.')
    return
  }
  if (!await closeJob(step.job)) return
  if (category === 'x') { await runX(token, subject, step.found.text); return }
  const { cat, news, picture, trace } = await prepare(category, subject, step.found)
  console.log('breaking[' + category + ']', trace.join(' / '))
  if (!news) { await dmOwner(token, '🚨 Impossible de rédiger. Réessaie avec un sujet plus précis.'); return }
  await sendDraft(token, { en: news.en, fr: news.fr, threadId: cat.threadId, home: cat.home, photo: picture, logSlot: cat.logSlot, logText: news.item.head, label: cat.label, everywhere: true })
}

Deno.serve(async (req: Request) => {
  const secret = Deno.env.get('CRON_SECRET')
  if (!secret || req.headers.get('x-cron-secret') !== secret) return new Response('forbidden', { status: 403 })
  const token = Deno.env.get('BOT_TOKEN')
  if (!token) return new Response('missing config', { status: 500 })
  let body: any = {}
  try { body = await req.json() } catch { /* corps invalide */ }
  const category = String(body?.category || '').toLowerCase(), subject = String(body?.subject || '').trim()
  if ((!CAT[category] && category !== 'x') || !subject) return new Response(JSON.stringify({ error: 'bad request' }), { status: 400 })
  if (body?.dryRun === true && category !== 'x') {
    const step = await searchStep(searchPrompt(CAT[category].topic, subject), 'demand', readCarry(null))
    if (!step.found) return new Response(JSON.stringify(step), { status: 200 })
    const { news, picture, trace } = await prepare(category, subject, step.found)
    return new Response(JSON.stringify({ en: news?.en, fr: news?.fr, image: picture?.url || '', trace }, null, 2), { status: 200, headers: { 'Content-Type': 'application/json' } })
  }
  ;(globalThis as any).EdgeRuntime?.waitUntil?.(run(token, category, subject, readCarry(body?.carry)).catch(async (e) => {
    console.error('breaking bg exception', String(e))
    await dmOwner(token, '🚨 Erreur inattendue, réessaie.')
  }))
  return new Response('accepted', { status: 202 })
})
