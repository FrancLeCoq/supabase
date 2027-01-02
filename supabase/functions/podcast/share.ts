// ================================================================
//  podcast/share.ts — envoi d'un podcast dans les sujets Telegram du Chicken Coop : un seul message, avec les sujets, puis 🇫🇷 et son lecteur,
//  🇬🇧 et son lecteur, et le bouton de traduction du texte. C'est un message « riche » (sendRichMessage), le seul qui porte deux lecteurs ;
//  si Telegram le refuse, le texte part seul, suivi des deux lecteurs. Les canaux sont dans PLACES, le choix dans /podcast.
//  Les reseaux ne prennent pas le son seul : ils recoivent la video de l'episode (clip.ts), en francais seulement, par la file des reseaux.
// ================================================================
import { esc, stripTags, tfetch, xSize } from '../_shared/ai.ts'
import { fileUrl, PLACES, type Podcast, POINTS } from '../_shared/podcast.ts'
import { dropCopies } from '../_shared/feeds.ts'
import { COOP_CHAT_ID, db, type Lang, langRow, OWNER_ID, postI18n, tg } from '../_shared/publish.ts'

const NL = '\n', SITE = 'https://franclecoq.github.io/', MARK = { morning: '🌅', midday: '☀️', evening: '🌙', special: '🎙️' }
// Le matin dit bonjour au groupe, le soir bonne nuit : ces deux messages remplacent ceux d'avant.
const HELLO = { en: { morning: 'Good morning, Coop! Your four big stories:', midday: 'Good afternoon, Coop! Your four big stories:', evening: 'Good night, Coop! The day in four big stories:' }, fr: { morning: 'Bonjour le poulailler ! Les quatre grandes actus :', midday: 'Bel après-midi le poulailler ! Les quatre grandes actus :', evening: 'Bonne nuit le poulailler ! La journée en quatre grandes actus :' } }
// Ouvre la fenetre d'ecoute du site, dans cette langue (js/podcast.js).
export const listenUrl = (id: number, lang: Lang) => SITE + '?ecouter=' + id + '&lang=' + lang
export const dayOf = (p: Podcast, lang: Lang) => new Date(p.publish_at || Date.now()).toLocaleDateString(lang === 'fr' ? 'fr-FR' : 'en-GB', { timeZone: 'Europe/Paris', day: 'numeric', month: 'long' })
const nameOf = (p: Podcast, lang: Lang) => p.kind === 'special' ? p[lang].title || '' : POINTS[p.kind][lang] + ' · ' + dayOf(p, lang)
const topicsOf = (p: Podcast, lang: Lang) => p.kind === 'special' ? [] : p[lang].topics || []
// Un point du jour : son nom et ses sujets (les « most » premiers). Un podcast du owner : son titre et son resume.
export function words(p: Podcast, lang: Lang, most = 9): string {
  const list = topicsOf(p, lang).slice(0, most)
  return MARK[p.kind] + ' <b>' + esc(p.kind === 'special' ? p[lang].title || '' : POINTS[p.kind][lang]) + '</b>' + (p.kind === 'special' ? '' : ' · ' + dayOf(p, lang)) + NL + NL + (list.length ? list.map((t) => '• ' + esc(t)).join(NL) : esc(p[lang].summary || ''))
}

// -- Telegram ---------------------------------------------------
const AI = { fr: '🎧 Voix générées par IA', en: '🎧 AI-generated voices' }, hello = (p: Podcast, lang: Lang) => p.kind === 'special' ? '' : HELLO[lang][p.kind]
// Les lecteurs s'appellent « fr » et « en » : tg://audio?id=…
export function rich(p: Podcast, lang: Lang): string {
  const s = p[lang], list = topicsOf(p, lang)
  return '<h3>' + MARK[p.kind] + ' ' + esc(nameOf(p, lang)) + '</h3>' + (s.photo ? '<img src="' + esc(fileUrl(s.photo)) + '"/>' : '')
    + (list.length ? '<p>' + esc(hello(p, lang)) + '</p><ul>' + list.map((t) => '<li>' + esc(t) + '</li>').join('') + '</ul>' : '<p>' + esc(s.summary || '') + '</p>')
    + '<p>🇫🇷 <b>Français</b></p><audio src="tg://audio?id=fr"></audio><p>🇬🇧 <b>English</b></p><audio src="tg://audio?id=en"></audio><footer>' + AI[lang] + '</footer>'
}
const bytes = async (url: string) => { const res = await tfetch(url, {}, 25000).catch(() => null); return res?.ok ? await res.arrayBuffer() : null }
type Sounds = { fr: ArrayBuffer; en: ArrayBuffer; cover: ArrayBuffer | null }
const LANGS = ['fr', 'en'] as const
// Un envoi avec ses fichiers. refused : Telegram a dit non, rien n'est parti ; sans reponse, c'est peut-etre parti.
async function send(token: string, method: string, fields: Record<string, unknown>, s: Sounds): Promise<{ result?: any; refused?: string }> {
  const form = new FormData(); for (const [k, v] of Object.entries(fields)) form.append(k, typeof v === 'object' ? JSON.stringify(v) : String(v))
  for (const l of LANGS) form.append(l, new Blob([s[l]], { type: 'audio/mpeg' }), 'le-coq-francais-' + l + '.mp3')
  if (s.cover) form.append('cover', new Blob([s.cover], { type: 'image/jpeg' }), 'cover.jpg')
  try {
    const r = await (await tfetch('https://api.telegram.org/bot' + token + '/' + method, { method: 'POST', body: form }, 60000)).json()
    if (!r?.ok) console.error('podcast', method, JSON.stringify(r).slice(0, 300))
    return r?.ok ? { result: r.result } : { refused: String(r?.description || 'refus') }
  } catch (e) { console.error('podcast', method, String(e).slice(0, 200)); return {} }
}
const player = (p: Podcast, l: Lang, cover: boolean) => ({ type: 'audio', media: 'attach://' + l, title: nameOf(p, l), performer: 'Le Coq Français', duration: p[l].seconds, ...(cover ? { thumbnail: 'attach://cover' } : {}) })
// Les sons d'un message envoye, dans l'ordre : Telegram les garde, la traduction les reprend sans les renvoyer.
function kept(x: any, found: string[] = []): string[] { if (x && typeof x === 'object') { if (x.audio?.file_id) found.push(x.audio.file_id); for (const v of Object.values(x)) kept(v, found) } return found }
async function post(token: string, p: Podcast, home: Lang, to: Record<string, unknown>, s: Sounds): Promise<{ ids: number[]; media: unknown[]; note: string }> {
  const r = await send(token, 'sendRichMessage', { ...to, rich_message: { html: rich(p, home), media: LANGS.map((id) => ({ id, media: player(p, id, !!s.cover) })) }, reply_markup: { inline_keyboard: [langRow(home)] } }, s)
  const sounds = kept(r.result?.rich_message)
  return { ids: r.result ? [Number(r.result.message_id)] : [], media: LANGS.map((id, i) => ({ id, media: { type: 'audio', media: sounds[i] || fileUrl(p[id].audio) } })), note: r.result ? '' : r.refused || 'sans réponse' }
}
// Rend les messages envoyes, pour pouvoir les retirer. offSite : le podcast est deja dans le fil du site, son message n'y va pas.
export async function share(p: Podcast, nets: number, token: string): Promise<{ sent: { chat: number; ids: number[] }[]; missed: string[] }> {
  const places = PLACES.filter((x) => nets & x.bit && !x.net), sent: { chat: number; ids: number[] }[] = [], missed: string[] = []; if (!places.length) return { sent, missed }
  const s = await sounds(p); if (!s) return { sent, missed: places.map((x) => x.name) }
  for (const place of places) {
    const to = { chat_id: COOP_CHAT_ID, ...(place.threadId ? { message_thread_id: place.threadId } : {}) }, r = await post(token, p, place.home, to, s); let ids = r.ids
    if (ids.length) await db('news_i18n', { method: 'POST', body: JSON.stringify({ chat_id: COOP_CHAT_ID, message_id: ids[0], en: rich(p, 'en'), fr: rich(p, 'fr'), html: true, off_site: true, rich: r.media }) }, 'resolution=merge-duplicates,return=minimal')
    else if (r.note !== 'sans réponse') {
      const text = (l: Lang) => words(p, l) + NL + NL + '<i>' + AI[l] + '</i>', photo = p[place.home].photo
      const { id } = await postI18n(token, { threadId: place.threadId, photo: photo ? { url: fileUrl(photo) } : null, home: place.home, en: text('en'), fr: text('fr'), offSite: true })
      const two = await send(token, 'sendMediaGroup', { ...to, media: LANGS.map((l) => ({ ...player(p, l, !!s.cover), caption: l === 'fr' ? '🇫🇷 Français' : '🇬🇧 English' })) }, s)
      ids = [id, ...[two.result || []].flat().map((m: any) => Number(m?.message_id))].filter(Boolean)
    }
    if (ids.length) sent.push({ chat: COOP_CHAT_ID, ids }); else missed.push(place.name)
  }
  return { sent, missed }
}
async function sounds(p: Podcast): Promise<Sounds | null> {
  const [fr, en, cover] = await Promise.all([bytes(fileUrl(p.fr.audio)), bytes(fileUrl(p.en.audio)), bytes(SITE + 'img/podcast.jpg')])
  return fr && en ? { fr, en, cover } : null
}
// Essai : le message part chez le owner sans sonnerie, puis s'efface aussitot. Rend ce que Telegram en a fait.
export async function trial(p: Podcast, token: string) {
  const s = await sounds(p); if (!s) return { error: 'sons' }
  const r = await post(token, p, 'en', { chat_id: OWNER_ID, disable_notification: true }, s), id = r.ids[0]
  const turned = id ? await tg(token, 'editMessageText', { chat_id: OWNER_ID, message_id: id, rich_message: { html: rich(p, 'fr'), media: r.media }, reply_markup: { inline_keyboard: [langRow('en')] } }) : null
  if (id) await tg(token, 'deleteMessage', { chat_id: OWNER_ID, message_id: id })
  return { sent: !!id, note: r.note, media: r.media.length, kept: r.media.every((m: any) => !String(m.media.media).startsWith('http')), translated: !!turned, cover: !!s.cover }
}

// -- Reseaux ----------------------------------------------------
// X gratuit s'arrete a 280 caracteres : les derniers sujets sautent, ils restent sur l'image. Instagram et TikTok ne rendent pas les liens cliquables : l'adresse du site suffit.
export function netText(p: Podcast, max = 490, plain = false): string {
  const end = NL + NL + (plain ? '🎧 Voix IA. Tous les podcasts, en 🇫🇷 et 🇬🇧 : franclecoq.github.io' + NL + NL + '#actu #info #podcast' : '🎧 Voix IA. L’épisode en 🇫🇷 ou 🇬🇧 : ' + listenUrl(p.id, 'fr'))
  for (let n = 9; n > 0; n--) { const t = words(p, 'fr', n) + end; if (xSize(stripTags(t)) <= max) return t }
  return words({ ...p, fr: { ...p.fr, topics: [], summary: '' } }, 'fr').trim() + end
}
// La video ne dure pas plus de 2 min 20 sur X gratuit. file vide : le texte et le lien partent sans elle, sauf la ou une video est obligatoire.
const X_LONGEST = 139, tag = (id: number, net: string) => 'podcast' + id + '-' + net
// tall : les reseaux a video verticale, ou les autres.
export async function onNets(p: Podcast, nets: number, file: string, paid: boolean, tall = false): Promise<string[]> {
  const missed: string[] = []
  for (const { net, name } of PLACES.filter((x) => nets & x.bit && x.net && !!x.tall === tall)) {
    const x = net === 'x' && !paid, fileId = file && !(x && (p.fr.seconds || 0) > X_LONGEST) ? 'video:pod:' + file : ''
    if (tall && !fileId) { missed.push(name); continue }
    const body = { text: netText(p, x ? 280 : 490, tall), fileId, ...(fileId ? { ai: true } : {}), ...(tall ? { to: net } : {}), copy: tag(p.id, net!) }
    if (!await db('social_queue', { method: 'POST', body: JSON.stringify({ fn: net === 'x' || tall ? 'buffer' : net, body, publish_at: new Date(Date.now() + Math.random() * 480000).toISOString() }) })) missed.push(name)
  }
  return missed
}
export async function unshare(p: Podcast, token: string): Promise<void> {
  await dropCopies(PLACES.filter((x) => x.net).map((x) => tag(p.id, x.net!)))
  for (const s of p.sent || []) await tg(token, 'deleteMessages', { chat_id: s.chat, message_ids: s.ids })
}
