// ================================================================
//  hot-wings — photo de 18h55 et de 21h40 (topic Hot Wings, 1488).
//
//  Le NAS choisit et telecharge la photo (Reddit bloque Supabase), puis
//  l'envoie ici. Elle est gardee jusqu'a son creneau, puis publiee 1 a 15 min plus
//  tard, au hasard (social_queue) : le NAS peut l'envoyer en avance, des 14h20. L'IA ecrit un message different a chaque fois, EN + FR.
//  Boutons : acces au Golden Rooster par le bot + traduction FR.
//
//  POST ?time=14:20|18:55|21:40[&test=1], corps = la photo.
//  Securite : x-nas-time + x-nas-sign (HMAC du token du bot, que le NAS a
//  deja), ou x-cron-secret. Avec x-cron-secret, corps JSON { photo: <url> },
//  ou { held: true, time } pour la photo gardee.
//  Reponse : { ok, later?, stopped?, error? }. stopped : rubrique arretee par /stop, rien n'est publie.
// ================================================================
import { esc, formatCall, proofread } from '../_shared/ai.ts'
import { off } from '../_shared/feeds.ts'
import { fromNas } from '../_shared/nas.ts'
import { db, logTopic, markSent, OWNER_ID, type Photo, postI18n, recentTopics } from '../_shared/publish.ts'
import { dropPhoto, heldPhoto, holdPhoto } from '../_shared/uploads.ts'

const NL = String.fromCharCode(10)
const THREAD = 1488
const LINK = 'https://t.me/FrancisLeCoqBot?start=spicy'   // parcours d'acces au Golden Rooster
const LOG = 'hot_wings'
const pick = <T>(list: T[]): T => list[Math.floor(Math.random() * list.length)]

interface Slot { job: string; at: string; goal: string; angles: string[]; buttons: string[]; backup: [string, string][] }
const FIRST: Slot = {
  job: 'hot-wings-noon', at: '18:55',
  goal: 'It is early evening, work is over. Tease the reader playfully and invite them to the private group for more photos and videos.',
  angles: ['the end of the working day', 'an appetizer metaphor', 'the weather and the heat', 'a wink at the boss or at work', 'a short question to the reader', 'a mock warning', 'happy hour', 'curiosity about what is behind the door', 'dinner that can wait', 'a tiny confession'],
  buttons: ['🌶️ See more', '🔥 Want more?', '👀 Take a look', '🍒 More this way', '😏 Come closer'],
  backup: [["Happy hour just got a lot warmer. The rest is waiting for you. 🍒", "L'apéro vient de monter en température. La suite t'attend. 🍒"],
    ['Consider this the appetizer. The main course is one tap away. 😏', "Vois ça comme l'entrée. Le plat principal est à un clic. 😏"],
    ['Just a little teaser before dinner. 🌶️', "Un petit avant-goût, juste avant le dîner. 🌶️"]],
}
const EVENING: Slot = {
  job: 'hot-wings-evening', at: '21:40',
  goal: 'It is almost 10 pm. Wish the reader a lovely, sweet and gentle evening, then invite them to the private group for more comforting photos and videos (always name "photos and videos").',
  angles: ['the end of a long day', 'a soft blanket and dim lights', 'a candle or a glass of wine', 'the quiet of the evening', 'a tender little note', 'the night falling', 'a slow bath', 'music playing low', 'the sofa calling', 'letting go of the stress of the day'],
  buttons: ['🌙 More sweetness', '💋 Keep the evening going', '✨ More this way', '🕯️ Come unwind', '🌶️ A softer night'],
  backup: [['Have a lovely, gentle evening. More comforting photos and videos are waiting for you. 🌙', "Belle et douce soirée à toi. D'autres photos et vidéos réconfortantes t'attendent. 🌙"],
    ['The day is over, time to unwind. Sweet evening, and see you just behind the door. 🕯️', 'La journée est finie, place à la détente. Douce soirée, on t\'attend juste derrière la porte. 🕯️'],
    ['Lights down, shoulders down. Enjoy a soft evening with a little more comfort. ✨', "Lumières tamisées, épaules relâchées. Passe une douce soirée, avec un peu plus de réconfort. ✨"]],
}

// Ce que Telegram accepte comme photo : JPEG, PNG ou WebP de 10 Mo au plus. Le reste est refuse tout de suite, pour que le NAS en choisisse une autre.
const isPhoto = (b: Uint8Array) => b.length < 10485760 && /^(ffd8ff|89504e47|52494646.{8}57454250)/.test([...b.subarray(0, 12)].map((x) => x.toString(16).padStart(2, '0')).join(''))
// Vrai si la photo attend son tour. Au moindre souci, elle part tout de suite, comme avant.
const wait = async (slot: Slot, time: string, bytes: Uint8Array) => await holdPhoto(slot.job, bytes)
  && !!await db('social_queue', { method: 'POST', body: JSON.stringify({ fn: 'hot-wings', body: { held: true, time }, publish_at: turn(slot.at) }) })
// 1 a 15 minutes apres l'heure du creneau (Paris), ou apres maintenant si elle est passee.
export function turn(at: string, now = Date.now()): string {
  const [h, m] = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(now).split(':').map(Number)
  const left = Math.max(0, Number(at.slice(0, 2)) * 60 + Number(at.slice(3)) - h * 60 - m)
  return new Date(Math.floor(now / 60000) * 60000 + (left + 1 + Math.floor(Math.random() * 15)) * 60000).toISOString()
}

async function write(slot: Slot): Promise<[string, string]> {
  const recent = (await recentTopics('eq.' + LOG, 240)).map((t) => t.summary)
  const out = await formatCall([
    'You write the short caption of a suggestive but tasteful photo of adults, in an 18+ Telegram community.',
    slot.goal,
    'Angle for today: ' + pick(slot.angles) + '.',
    '',
    'RULES:',
    '- 1 or 2 short sentences, 200 characters maximum, 1 or 2 emojis. Warm, original, natural.',
    '- Suggestive at most: nothing explicit, no body parts, no description of the photo, nothing about age.',
    '- No link, no hashtag, no markdown, no rooster or animal pun. A button sits under the message: do not write "click here".',
    ...(recent.length ? ['- Must differ in wording, opening and idea from these recent captions:', ...recent.slice(-12).map((r) => '  * ' + r)] : []),
    '',
    'Speak to ONE reader. Then rewrite it as a French native would say it, simple and fluid, not word for word. Always "tu", never "vous", with correct agreements. Same idea and emojis.',
    'Output EXACTLY two lines:', 'EN: <caption>', 'FR: <caption>',
  ].join(NL), 1)
  const get = (k: string) => (out.match(new RegExp('^\\W*' + k + '\\W*:\\s*(.+)$', 'mi'))?.[1] || '').replace(/\*+/g, '').trim()
  const en = get('EN'), fr = get('FR')
  const good = (t: string) => t.length >= 15 && t.length <= 350 && !/https?:|t\.me/i.test(t)
  if (good(en) && good(fr)) return await proofread([en, fr]) as [string, string]
  console.error('hot-wings: texte de secours', out.slice(0, 120))
  return pick(slot.backup)
}

Deno.serve(async (req: Request) => {
  const reply = (body: unknown, status = 200) => Response.json(body, { status })
  const secret = Deno.env.get('CRON_SECRET'), token = Deno.env.get('BOT_TOKEN')
  if (!secret || !token) return reply({ ok: false, error: 'missing config' }, 500)
  const q = new URL(req.url).searchParams, test = q.get('test') === '1'
  const internal = req.headers.get('x-cron-secret') === secret, body = internal ? await req.json().catch(() => null) : null
  const held = body?.held === true, time = q.get('time') || String(body?.time || '')
  if (!internal && !await fromNas(req, token, 'hot-wings', time + ':' + (test ? '1' : '0'))) return reply({ ok: false, error: 'forbidden' }, 403)
  if (req.method !== 'POST' || !/^\d\d:\d\d$/.test(time)) return reply({ ok: false, error: 'bad request' }, 400)

  const slot = Number(time.slice(0, 2)) < 20 ? FIRST : EVENING
  if (!test && await off('hotwings')) { if (held) await dropPhoto(slot.job); return reply({ ok: true, stopped: true }) }
  let photo: Photo = null
  try {
    if (held) {
      const bytes = await heldPhoto(slot.job)
      if (bytes) photo = { bytes, mime: 'image/jpeg' }
    } else if (internal) photo = { url: String(body?.photo || '') }
    else {
      const bytes = new Uint8Array(await req.arrayBuffer())
      if (bytes.length > 1000) photo = { bytes, mime: 'image/jpeg' }
    }
  } catch { /* corps invalide */ }
  // 503 : la base rappelle une minute plus tard (retry_failed_fn_calls).
  if (!photo) return reply({ ok: false, error: 'photo' }, held ? 503 : 400)

  // Le NAS retente en cas de coupure : jamais deux photos pour un meme creneau.
  if (!test) {
    const sent = await db('automation_sent?day=eq.' + new Date().toISOString().slice(0, 10) + '&job_key=eq.' + slot.job + '&select=job_key')
    if (sent && (await sent.json()).length) return reply({ ok: true, already: true })
    if (!internal && 'bytes' in photo && isPhoto(photo.bytes)) {
      const queued = await db('social_queue?fn=eq.hot-wings&select=id&limit=1')
      if (queued && (await queued.json()).length) return reply({ ok: true, already: true })
      if (await wait(slot, time, photo.bytes)) return reply({ ok: true, later: true })
    }
  }
  const [en, fr] = await write(slot)
  const r = await postI18n(token, { threadId: test ? 0 : THREAD, chatId: test ? OWNER_ID : undefined, photo, photoOnly: true, en: esc(en), fr: esc(fr), protect: true, rows: [[{ text: pick(slot.buttons), url: LINK }]] })
  if (!r.id) {
    // Debut du fichier : dit si le NAS a envoye autre chose qu'une image.
    if ('bytes' in photo) console.error('hot-wings: fichier refuse', photo.bytes.length, new TextDecoder('latin1').decode(photo.bytes.subarray(0, 160)).replace(/[^\x20-\x7e]/g, '.'))
    return reply({ ok: false, error: 'photo' }, held ? 503 : 200)
  }
  if (!test) { await markSent(slot.job); await logTopic(LOG, en) }
  if (held) await dropPhoto(slot.job)
  console.log('hot-wings', time, test ? 'test' : 'poste', en)
  return reply({ ok: true, en, fr })
})
