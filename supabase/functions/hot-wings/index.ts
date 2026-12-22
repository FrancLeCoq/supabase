// ================================================================
//  hot-wings — photo de 14h20 et de 21h40 (topic Hot Wings, 1488).
//
//  Le NAS choisit et telecharge la photo (Reddit bloque Supabase), puis
//  l'envoie ici. L'IA ecrit un message different a chaque fois, EN + FR.
//  Boutons : acces au Golden Rooster par le bot + traduction FR.
//
//  POST ?time=14:20|21:40[&test=1], corps = la photo.
//  Securite : x-nas-time + x-nas-sign (HMAC du token du bot, que le NAS a
//  deja), ou x-cron-secret. Avec x-cron-secret, corps JSON { photo: <url> }.
//  Reponse : { ok, error? }.
// ================================================================
import { esc, formatCall } from '../_shared/ai.ts'
import { db, logTopic, markSent, OWNER_ID, type Photo, postI18n, recentTopics } from '../_shared/publish.ts'

const NL = String.fromCharCode(10)
const THREAD = 1488
const LINK = 'https://t.me/FrancisLeCoqBot?start=spicy'   // parcours d'acces au Golden Rooster
const LOG = 'hot_wings'
const pick = <T>(list: T[]): T => list[Math.floor(Math.random() * list.length)]

interface Slot { job: string; goal: string; angles: string[]; buttons: string[]; backup: [string, string][] }
const NOON: Slot = {
  job: 'hot-wings-noon',
  goal: 'It is early afternoon. Tease the reader playfully and invite them to the private group for more photos and videos.',
  angles: ['the lunch break', 'a dessert metaphor', 'the weather and the heat', 'a wink at the boss or at work', 'a short question to the reader', 'a mock warning', 'a coffee break', 'curiosity about what is behind the door', 'a siesta', 'a tiny confession'],
  buttons: ['🌶️ See more', '🔥 Want more?', '👀 Take a look', '🍒 More this way', '😏 Come closer'],
  backup: [["Lunch break just got a lot warmer. The rest is waiting for you. 🍒", "La pause déjeuner vient de monter en température. La suite t'attend. 🍒"],
    ['Consider this the appetizer. The main course is one tap away. 😏', "Vois ça comme l'entrée. Le plat principal est à un clic. 😏"],
    ['Just a little teaser for this afternoon. 🌶️', "Un petit avant-goût pour cet après-midi. 🌶️"]],
}
const EVENING: Slot = {
  job: 'hot-wings-evening',
  goal: 'It is 9:40 pm. Wish the reader a lovely, sweet and gentle evening, then invite them to the private group for more comforting photos and videos (always name "photos and videos").',
  angles: ['the end of a long day', 'a soft blanket and dim lights', 'a candle or a glass of wine', 'the quiet of the evening', 'a tender little note', 'the night falling', 'a slow bath', 'music playing low', 'the sofa calling', 'letting go of the stress of the day'],
  buttons: ['🌙 More sweetness', '💋 Keep the evening going', '✨ More this way', '🕯️ Come unwind', '🌶️ A softer night'],
  backup: [['Have a lovely, gentle evening. More comforting photos and videos are waiting for you. 🌙', "Belle et douce soirée à toi. D'autres photos et vidéos réconfortantes t'attendent. 🌙"],
    ['The day is over, time to unwind. Sweet evening, and see you just behind the door. 🕯️', 'La journée est finie, place à la détente. Douce soirée, on t\'attend juste derrière la porte. 🕯️'],
    ['Lights down, shoulders down. Enjoy a soft evening with a little more comfort. ✨', "Lumières tamisées, épaules relâchées. Passe une douce soirée, avec un peu plus de réconfort. ✨"]],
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
  if (good(en) && good(fr)) return [en, fr]
  console.error('hot-wings: texte de secours', out.slice(0, 120))
  return pick(slot.backup)
}

async function signed(req: Request, token: string, what: string): Promise<boolean> {
  const time = req.headers.get('x-nas-time') || '', sign = req.headers.get('x-nas-sign') || ''
  if (!/^[0-9a-f]{64}$/.test(sign) || !(Math.abs(Date.now() / 1000 - Number(time)) < 600)) return false
  const enc = new TextEncoder()
  const key = await crypto.subtle.importKey('raw', enc.encode(token), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify'])
  return crypto.subtle.verify('HMAC', key, Uint8Array.from(sign.match(/../g)!, (h) => parseInt(h, 16)), enc.encode('hot-wings:' + time + ':' + what))
}

Deno.serve(async (req: Request) => {
  const reply = (body: unknown, status = 200) => Response.json(body, { status })
  const secret = Deno.env.get('CRON_SECRET'), token = Deno.env.get('BOT_TOKEN')
  if (!secret || !token) return reply({ ok: false, error: 'missing config' }, 500)
  const q = new URL(req.url).searchParams, time = q.get('time') || '', test = q.get('test') === '1'
  const internal = req.headers.get('x-cron-secret') === secret
  if (!internal && !await signed(req, token, time + ':' + (test ? '1' : '0'))) return reply({ ok: false, error: 'forbidden' }, 403)
  if (req.method !== 'POST' || !/^\d\d:\d\d$/.test(time)) return reply({ ok: false, error: 'bad request' }, 400)

  let photo: Photo = null
  try {
    if (internal) photo = { url: String((await req.json()).photo || '') }
    else {
      const bytes = new Uint8Array(await req.arrayBuffer())
      if (bytes.length > 1000) photo = { bytes, mime: 'image/jpeg' }
    }
  } catch { /* corps invalide */ }
  if (!photo) return reply({ ok: false, error: 'photo' }, 400)

  const slot = Number(time.slice(0, 2)) < 18 ? NOON : EVENING
  // Le NAS retente en cas de coupure : jamais deux photos pour un meme creneau.
  if (!test) {
    const sent = await db('automation_sent?day=eq.' + new Date().toISOString().slice(0, 10) + '&job_key=eq.' + slot.job + '&select=job_key')
    if (sent && (await sent.json()).length) return reply({ ok: true, already: true })
  }
  const [en, fr] = await write(slot)
  const r = await postI18n(token, { threadId: test ? 0 : THREAD, chatId: test ? OWNER_ID : undefined, photo, photoOnly: true, en: esc(en), fr: esc(fr), protect: true, rows: [[{ text: pick(slot.buttons), url: LINK }]] })
  if (!r.id) {
    // Debut du fichier : dit si le NAS a envoye autre chose qu'une image.
    if ('bytes' in photo) console.error('hot-wings: fichier refuse', photo.bytes.length, new TextDecoder('latin1').decode(photo.bytes.subarray(0, 160)).replace(/[^\x20-\x7e]/g, '.'))
    return reply({ ok: false, error: 'photo' })
  }
  if (!test) { await markSent(slot.job); await logTopic(LOG, en) }
  console.log('hot-wings', time, test ? 'test' : 'poste', en)
  return reply({ ok: true, en, fr })
})
