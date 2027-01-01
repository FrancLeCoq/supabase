// ================================================================
//  ai-check — diagnostic : quels modeles la cle peut-elle utiliser, et
//  lesquels savent chercher sur le web ? Appel manuel uniquement.
//  Body : {}                              -> liste des modeles
//         { "test": ["gemini-..."] }      -> recherche web, un appel chacun
//         { "live": ["gemini-...live"] }  -> idem par l'API Live (WebSocket)
//                                            ("search": false = sans recherche)
//         { "long": 0 }                 -> attente longue sur Gemma (0 = 26B, 1 = 31B)
//         { "translate": [{ "head", "summary", "tag", "fr": { idem } }], "chars" } -> traduction francaise des actus (ou celle de « fr »), puis sa derniere lecture
//         { "write": true, "ask" }     -> reponse des modeles de redaction, sans recherche
//         { "press": "world", "brief", "days" } -> sujets tires de la presse et verdicts, sans recherche
//           + "compose": n -> redige et controle les n premiers sujets, sans rien publier
//         { "judge": { "covered": ["29/12 ..."], "events": ["..."], "racing" } } -> redite, suite ou nouveaute ?
//         { "check": { "en", "fr", "facts" } } -> controle final d'un texte
//         { "spell": ["texte", ...] } -> textes apres relecture de l'orthographe
//         { "feeds": ["https://..."] } -> flux lisibles depuis Supabase ? read : taille du texte de 3 articles
//         { "posts": ["https://flux..."], "hours" } -> posts X recents cites dans les derniers articles de ces flux
//         { "amend": { "chat_id", "message_id", "en", "fr", "home" } } -> corrige une actu deja publiee sur Telegram (texte affiche et autre langue)
//         { "look": ["https://photo", ...], "ask": "autre consigne" } -> ce que le titre ne doit pas cacher sur ces photos
//         { "upload": 26 }              -> depot d'une video fictive de 26 Mo dans Supabase, relecture, effacement (aucun envoi)
//         { "copy": "video:ID" }      -> copie d'une video de Telegram, lue cinq fois a la meme adresse, puis effacee
//         { "drop": true }            -> lien prive ou deposer un son ; { "listen": { "id", "ask" } } -> Gemini l'ecoute
//         { "say": { "model", "request" } } -> dialogue dit par Gemini, rendu en lien prive (studio.ts)
//  « ask » : autre question que celle par defaut.
//  Securite : header x-cron-secret == CRON_SECRET.
// ================================================================
import { look } from '../photo-title/look.ts'
import { drop, listen, say } from './studio.ts'
import { factCheck, formatCall, proofread, readFrench, startLongSearch, translateNews, writeNews } from '../_shared/ai.ts'
import { judge, PRESS_RULES, published, readEvents } from '../_shared/news.ts'
import { articleText, type Beat, pressEvents } from '../_shared/press.ts'
import { db, type Lang, langRow, tg } from '../_shared/publish.ts'
import { open, parseFeed, postIds, postTime } from '../_shared/trends.ts'
import { addUpload, getUpload, readLink, removeFiles, share, storedMb, uploadLink, uploadOf } from '../_shared/uploads.ts'
import { photoLink } from '../_shared/social.ts'

const BASE = 'https://generativelanguage.googleapis.com/v1beta/'
const DEFAULT_ASK = 'Use Google Search: give one important world news headline from today with its media source. One sentence.'

// Le meme chemin que la page d'envoi : autorisation du navigateur, depot sans cle, lecture par les reseaux.
async function upload(mb: number) {
  const u = await addUpload({ kind: 'post', text: 'test', media: '', gif: false }), t0 = Date.now()
  if (!u) return { error: 'table uploads' }
  const link = await uploadLink(u.id), before = await storedMb(u.id), page = 'https://franclecoq.github.io'
  const put = (type: string, n: number) => fetch(link, { method: 'PUT', headers: { 'Content-Type': type, Origin: page }, body: new Uint8Array(n) })
  const ask = await fetch(link, { method: 'OPTIONS', headers: { Origin: page, 'Access-Control-Request-Method': 'PUT', 'Access-Control-Request-Headers': 'content-type' } })
  const wrong = await put('image/png', 10), sent = await put('video/mp4', mb * 1048576), again = await put('video/mp4', mb * 1048576)
  await Promise.all([ask, wrong, sent, again].map((r) => r.body?.cancel()))
  const mbIn = await storedMb(u.id), read = await readLink(u.id), part = await fetch(read, { headers: { Range: 'bytes=0-99' } }), bare = await fetch(read.split('?')[0].replace('/sign/', '/public/'))
  const got = (await part.arrayBuffer()).byteLength; await bare.body?.cancel()
  await removeFiles([u.id])
  return { before, cors: [ask.status, ask.headers.get('access-control-allow-origin'), ask.headers.get('access-control-allow-methods'), sent.headers.get('access-control-allow-origin')], wrong: wrong.status, sent: sent.status, again: again.status, mbIn, part: [part.status, got, part.headers.get('content-type'), part.headers.get('content-range')], sansLien: bare.status, after: await storedMb(u.id), ms: Date.now() - t0 }
}
// Copie d'une video de Telegram, puis cinq lectures a la meme adresse, comme les reseaux : combien viennent du cache ?
async function copy(fileId: string) {
  const t0 = Date.now(), media = await share(Deno.env.get('BOT_TOKEN') || '', fileId), id = uploadOf(media)
  if (!id) return { error: 'pas de copie', media: media.slice(0, 12) }
  const ms = Date.now() - t0, mb = await storedMb(id), links = await Promise.all([1, 2, 3, 4, 5].map(() => photoLink(media))), cache: string[] = []
  for (const link of links) { const res = await fetch(link); cache.push(res.status + ' ' + res.headers.get('cf-cache-status') + ' ' + ((await res.arrayBuffer()).byteLength / 1048576).toFixed(1) + ' Mo ' + res.headers.get('content-type')) }
  await removeFiles([id])
  return { ms, mb, adresses: new Set(links).size, cache, after: await storedMb(id), row: !!await getUpload(id), relais: (await photoLink(media)).split('?')[0].slice(-26) }
}
// Quels sites citent des posts X recents ? Un site qui refuse les robots reste a zero.
async function posts(feed: string, hours: number) {
  const since = Date.now() - hours * 3600000
  try {
    const res = await fetch(feed, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; NewsImageBot/1.0; link preview)' }, signal: AbortSignal.timeout(9000) }), items = parseFeed(await res.text()).filter((a) => !a.at || a.at > since).sort((a, b) => b.at - a.at)
    const read = await Promise.all(items.slice(0, 10).map(async (a) => { const { html } = await open(a.url, 8000); return { title: a.title.slice(0, 90), size: html.length, ids: [...postIds(html)].filter((id) => postTime(id) > since && postTime(id) < Date.now()) } }))
    return { feed, http: res.status, items: items.length, lus: read.filter((r) => r.size).length, posts: new Set(read.flatMap((r) => r.ids)).size, ex: read.filter((r) => r.ids.length).slice(0, 4).map((r) => r.title + ' [' + r.ids.slice(0, 2).join(' ') + ']') }
  } catch (e) { return { feed, error: String(e).slice(0, 90) } }
}
async function amend(a: { chat_id: number; message_id: number; en: string; fr: string; home?: Lang }) {
  const home = a.home || 'en', where = { chat_id: a.chat_id, message_id: a.message_id }, more = { ...where, parse_mode: 'HTML', reply_markup: { inline_keyboard: [langRow(home)] } }
  await db('news_i18n?chat_id=eq.' + a.chat_id + '&message_id=eq.' + a.message_id, { method: 'PATCH', body: JSON.stringify({ en: a.en, fr: a.fr }) }, 'return=minimal')
  const shown = await tg(Deno.env.get('BOT_TOKEN') || '', 'editMessageCaption', { ...more, caption: a[home] }) || await tg(Deno.env.get('BOT_TOKEN') || '', 'editMessageText', { ...more, text: a[home], disable_web_page_preview: true })
  return { shown: shown?.caption || shown?.text || null }
}
async function test(model: string, key: string, ASK: string) {
  const t0 = Date.now(), secs = () => Math.round((Date.now() - t0) / 1000)
  try {
    const res = await fetch(BASE + 'models/' + model + ':generateContent', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, signal: AbortSignal.timeout(100000),
      body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: ASK }] }], tools: [{ google_search: {} }] }),
    })
    const raw = await res.text()
    if (!res.ok) return { model, http: res.status, secs: secs(), quota: (raw.match(/"quotaId"\s*:\s*"[^"]+"/g) || []).join(' '), message: (raw.match(/"message"\s*:\s*"([^"]{0,200})/) || [])[1] }
    const c = JSON.parse(raw)?.candidates?.[0]
    return { model, http: 200, secs: secs(), finish: c?.finishReason, queries: c?.groundingMetadata?.webSearchQueries, sources: (c?.groundingMetadata?.groundingChunks || []).map((x: any) => x?.web?.title + ' ' + String(x?.web?.uri || '').slice(0, 90)), text: (c?.content?.parts || []).filter((p: any) => !p.thought).map((p: any) => p.text || '').join('').slice(0, 1800) }
  } catch (e) { return { model, secs: secs(), message: String(e) } }
}
function live(model: string, key: string, ASK: string, search: boolean): Promise<unknown> {
  const t0 = Date.now(), out = { model, api: 'live', secs: 0, sources: [] as string[], queries: [] as string[], text: '', message: '' }
  return new Promise((done) => {
    const ws = new WebSocket('wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent?key=' + key)
    const end = (message = '') => { clearTimeout(timer); out.message ||= message; out.secs = Math.round((Date.now() - t0) / 1000); try { ws.close() } catch { /* deja ferme */ } done(out) }
    const timer = setTimeout(() => end('timeout'), 90000)
    ws.onopen = () => ws.send(JSON.stringify({ setup: { model: 'models/' + model, generationConfig: { responseModalities: ['AUDIO'] }, outputAudioTranscription: {}, ...(search ? { tools: [{ googleSearch: {} }] } : {}) } }))
    ws.onmessage = async (ev) => {
      const m = JSON.parse(typeof ev.data === 'string' ? ev.data : ev.data instanceof Blob ? await ev.data.text() : new TextDecoder().decode(ev.data))
      if (m.setupComplete) ws.send(JSON.stringify({ clientContent: { turns: [{ role: 'user', parts: [{ text: ASK }] }], turnComplete: true } }))
      const s = m.serverContent
      if (s?.outputTranscription?.text) out.text += s.outputTranscription.text
      if (s?.groundingMetadata?.groundingChunks) out.sources = s.groundingMetadata.groundingChunks.map((x: any) => x?.web?.title + ' ' + String(x?.web?.uri || '').slice(0, 90))
      if (s?.groundingMetadata?.webSearchQueries) out.queries = s.groundingMetadata.webSearchQueries
      if (s?.turnComplete) end()
    }
    ws.onclose = (ev) => end('ferme ' + ev.code + ' ' + ev.reason.slice(0, 200))
    ws.onerror = () => { out.message ||= 'erreur websocket' }
  })
}

Deno.serve(async (req: Request) => {
  const secret = Deno.env.get('CRON_SECRET'), key = Deno.env.get('GEMINI_API_KEY')
  if (!secret || !key || req.headers.get('x-cron-secret') !== secret) return new Response('forbidden', { status: 403 })
  const body = await req.json().catch(() => ({}))
  const ask = String(body.ask || DEFAULT_ASK)
  let r: unknown
  if (body.long !== undefined) r = { id: await startLongSearch(ask, 0.3, Number(body.long)) }
  else if (Number(body.upload) > 0) r = await upload(Math.min(60, Number(body.upload)))
  else if (body.copy) r = await copy(String(body.copy))
  else if (body.drop) r = await drop()
  else if (body.listen) r = await listen(body.listen, key)
  else if (body.say) r = await say(body.say, key)
  else if (body.look) r = await Promise.all(body.look.map(async (u: string) => { const res = await fetch(u, { signal: AbortSignal.timeout(15000) }); return res.ok ? { u, spots: await look(new Uint8Array(await res.arrayBuffer()), body.ask) } : { u, http: res.status } }))
  else if (body.amend) r = await amend(body.amend)
  else if (body.posts) r = await Promise.all(body.posts.map((f: string) => posts(f, Number(body.hours) || 36)))
  else if (body.feeds) r = await Promise.all(body.feeds.map(async (u: string) => {
    try {
      const res = await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; NewsImageBot/1.0; link preview)' }, signal: AbortSignal.timeout(12000) }), html = await res.text(), items = parseFeed(html).sort((a, b) => b.at - a.at)
      return { u, http: res.status, to: res.url === u ? undefined : res.url.slice(0, 120), size: html.length, items: items.length, day: items.filter((i) => i.at > Date.now() - 30 * 3600000).length, last: items.slice(0, 2).map((i) => i.title.slice(0, 80)), text: items.length ? undefined : articleText(html).slice(0, 160),
        read: await Promise.all(items.slice(0, 3).map(async (i) => articleText((await open(i.url, 9000)).html).length)) }
    } catch (e) { return { u, error: String(e).slice(0, 120) } }
  }))
  else if (body.judge) r = await judge(body.judge.events.map((text: string) => ({ head: text.slice(0, 160), date: '', text })), body.judge.covered || [], 0, body.judge.racing === true)
  else if (body.press) {
    const covered = await published(/^(f1|motogp|racing)$/.test(body.press) ? 'racing' : 'news'), days = Number(body.days) || 1
    const p = await pressEvents({ beat: body.press as Beat, brief: String(body.brief || 'the biggest news of the last 24 hours') }, covered, days)
    const events = p.found ? readEvents(p.found.text) : []
    r = { trace: p.trace, leads: p.leads, verdicts: await judge(events, covered, days, /^(f1|motogp|racing)$/.test(body.press)), news: await Promise.all(events.slice(0, Number(body.compose) || 0).map((e) => writeNews('general news', e.text, PRESS_RULES, Number(body.chars) || undefined))), text: p.found?.text }
  }
  else if (body.check) r = { errors: await factCheck(String(body.check.en), String(body.check.fr), String(body.check.facts)) }
  else if (body.spell) r = await proofread(body.spell.map(String))
  else if (body.write) r = { text: await formatCall(ask) }
  else if (body.translate) r = await Promise.all(body.translate.map(async (n: any) => { const en = { theme: '', head: String(n.head), summary: String(n.summary || ''), tag: String(n.tag || '') }, max = Number(body.chars) || undefined, first = n.fr ? { ...en, ...n.fr } : await translateNews(en, max); return { first, read: first && await readFrench(en, first, max) } }))
  else if (body.test || body.live) r = await Promise.all([...(body.test || []).map((m: string) => test(m, key, ask)), ...(body.live || []).map((m: string) => live(m, key, ask, body.search !== false))])
  else {
    const res = await fetch(BASE + 'models?pageSize=300', { headers: { 'x-goog-api-key': key }, signal: AbortSignal.timeout(20000) })
    r = ((await res.json())?.models || []).map((m: any) => m.name.replace('models/', '') + ' [' + (m.supportedGenerationMethods || []).join(',') + ']')
  }
  return new Response(JSON.stringify(r, null, 1), { headers: { 'Content-Type': 'application/json' } })
})
