// ================================================================
//  _shared/publish.ts — envois Telegram, journal et brouillons.
// ================================================================
import { type Source, stripTags, tfetch } from './ai.ts'
import { isAdult } from './topics.ts'

export const COOP_CHAT_ID = Number(Deno.env.get('FACT_CHAT_ID') ?? '-1003842240104')
export const OWNER_ID = 6593812300
export type Lang = 'en' | 'fr'
export type Photo = { bytes: Uint8Array; mime: string } | { url: string } | null

// Boutons de langue (bascule geree par bot-handler via news_i18n).
export const langRow = (home: Lang) => home === 'fr'
  ? [{ text: 'Translate in English 🇬🇧', callback_data: 'nlangf:en' }]
  : [{ text: 'Translate in French 🇫🇷', callback_data: 'nlang:fr' }]

// -- Base de donnees (REST, service role) -----------------------
export async function db(path: string, init: RequestInit = {}, prefer = 'return=minimal'): Promise<Response | null> {
  const url = Deno.env.get('SUPABASE_URL'); const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!url || !key) return null
  try {
    const res = await tfetch(url + '/rest/v1/' + path, { ...init, headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json', Prefer: prefer } })
    if (!res.ok) { console.error('db', path.split('?')[0], res.status, (await res.text()).slice(0, 200)); return null }
    return res
  } catch (e) { console.error('db exception', String(e)); return null }
}
const today = () => new Date().toISOString().slice(0, 10)

export interface Topic { slot: string; summary: string; image_url: string | null; image_credit?: string | null; created_at: string }
// slotFilter = filtre PostgREST ("like.wr_*", "in.(a,b)"...). Sans hours : jour en cours.
export async function recentTopics(slotFilter: string, hours?: number): Promise<Topic[]> {
  const since = hours ? 'created_at=gte.' + encodeURIComponent(new Date(Date.now() - hours * 3600000).toISOString()) : 'day=eq.' + today()
  const res = await db('daily_news_log?' + since + '&slot=' + slotFilter + '&select=slot,summary,image_url,image_credit,created_at&order=created_at')
  const rows = res ? await res.json() : []
  return (Array.isArray(rows) ? rows : []).filter((r: any) => r && r.summary)
}
export const REFUSED = 'refused'   // slot d'un brouillon annule par le owner : pas repropose pendant 48 h
export async function logTopic(slot: string, summary: string, imageUrl = '', credit = ''): Promise<void> {
  await db('daily_news_log', { method: 'POST', body: JSON.stringify({ day: today(), slot, summary: summary.slice(0, 600), image_url: imageUrl || null, image_credit: credit || null }) })
}
// Memoire anti-repetition des actus, de Hot Wings et des posts du owner. Le nettoyage de nuit efface au-dela.
export const MEMORY_DAYS = 7
// Posts du owner (/post, /postprog) : meme memoire que les actus, pour que l'automatique ne les
// repete pas. Ceux des sujets adultes sont a part : leur texte ferait refuser une recherche d'actualite.
export const logPost = (text: string, places: number) => logTopic(isAdult(places) ? 'post_hot' : 'post', stripTags(text))
// soon : aussi ceux qui sont programmes, pour que l'automatique ne passe pas devant.
export async function ownerPosts(adult = false, soon = true): Promise<{ at: string; text: string }[]> {
  const [sent, waiting] = await Promise.all([recentTopics(adult ? 'in.(post,post_hot)' : 'eq.post', MEMORY_DAYS * 24),
    soon ? db('scheduled_posts?publish_at=not.is.null&text=neq.&select=text,places,created_at').then((r) => r ? r.json() : []) : []])
  return [...sent.map((t) => ({ at: t.created_at, text: t.summary })),
    ...waiting.filter((p: any) => adult || !isAdult(p.places)).map((p: any) => ({ at: p.created_at, text: p.text }))]
    .map((p) => ({ at: p.at, text: p.text.replace(/\s+/g, ' ').slice(0, 300) }))
}
// Marque l'ENVOI REEL pour le rapport quotidien.
export async function markSent(jobKey: string): Promise<void> {
  await db('automation_sent', { method: 'POST', body: JSON.stringify({ day: today(), job_key: jobKey }) }, 'resolution=merge-duplicates,return=minimal')
}

// -- Telegram ---------------------------------------------------
export async function tg(token: string, method: string, body: Record<string, any> | FormData, attempt = 1, ms = 25000): Promise<any> {
  try {
    const form = body instanceof FormData
    const res = await tfetch('https://api.telegram.org/bot' + token + '/' + method, form
      ? { method: 'POST', body }
      : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }, ms)
    const data = await res.json()
    if (!data?.ok) { console.error('tg', method, JSON.stringify(data).slice(0, 200)); return null }
    return data.result
  } catch (e) {
    console.error('tg exception', method, String(e))
    // Connexion jamais etablie : rien n'est parti, on peut renvoyer sans risque de doublon.
    if (attempt < 3 && /client error \(Connect\)/.test(String(e))) {
      await new Promise((r) => setTimeout(r, attempt * 1500))
      return tg(token, method, body, attempt + 1, ms)
    }
    return null
  }
}
export interface Sent { id: number; fileId: string }
// photo.url accepte aussi "video:ID" et "animation:ID" (video ou GIF deja chez Telegram),
// rendus tels quels dans fileId, avec le "|GIF" d'origine ou le "|up:ID" depose s'il y en a un.
// extra : champs Telegram en plus (message_thread_id, reply_markup, parse_mode).
export async function sendPhoto(token: string, chatId: number, photo: Photo, caption: string, extra: Record<string, any> = {}): Promise<Sent> {
  if (!photo) return { id: 0, fileId: '' }
  let r: any
  const clip = 'url' in photo ? photo.url.match(/^(video|animation):([^|]+)/) : null
  if (clip) {
    r = await tg(token, clip[1] === 'video' ? 'sendVideo' : 'sendAnimation', { chat_id: chatId, [clip[1]]: clip[2], ...(caption ? { caption } : {}), ...extra })
    return { id: Number(r?.message_id) || 0, fileId: r && 'url' in photo ? photo.url : '' }
  }
  if ('bytes' in photo) {
    const form = new FormData()
    form.append('chat_id', String(chatId))
    form.append('photo', new Blob([photo.bytes as BlobPart], { type: photo.mime }), 'photo.' + (photo.mime.split('/')[1] || 'jpg'))
    if (caption) form.append('caption', caption)
    for (const [k, v] of Object.entries(extra)) form.append(k, typeof v === 'object' ? JSON.stringify(v) : String(v))
    r = await tg(token, 'sendPhoto', form)
  } else r = await tg(token, 'sendPhoto', { chat_id: chatId, photo: photo.url, ...(caption ? { caption } : {}), ...extra })
  const sizes = r?.photo || []
  return { id: Number(r?.message_id) || 0, fileId: String(sizes[sizes.length - 1]?.file_id || '') }
}
// Credit photo (derniere ligne) : retire quand le message part sans la photo.
export const withCredit = (text: string, credit?: string) => credit ? text + '\n\n' + credit : text
export const noCredit = (text: string) => text.replace(/\n\n📷 <a [^\n]*$/, '')
// Publie (photo + legende, sinon texte seul) et enregistre EN/FR pour la bascule.
export async function postI18n(token: string, o: { threadId: number; photo: Photo; home?: Lang; en: string; fr: string; html?: boolean; chatId?: number; rows?: any[][]; protect?: boolean; photoOnly?: boolean }): Promise<Sent> {
  const chatId = o.chatId ?? COOP_CHAT_ID, home = o.home || 'en', html = o.html !== false
  const text = home === 'fr' ? o.fr : o.en
  const rows = [...(o.rows || []), ...(o.en && o.fr ? [langRow(home)] : [])]   // bouton seulement si l'autre langue existe
  const extra: Record<string, any> = rows.length ? { reply_markup: { inline_keyboard: rows } } : {}
  if (o.protect) extra.protect_content = true
  if (html) extra.parse_mode = 'HTML'
  if (o.threadId) extra.message_thread_id = o.threadId
  // Legende Telegram : 1024 caracteres max, dans LES DEUX langues.
  const fits = Math.max(stripTags(o.en).length, stripTags(o.fr).length) <= 1024
  let { id, fileId } = (o.photo && fits) ? await sendPhoto(token, chatId, o.photo, text, extra) : { id: 0, fileId: '' }
  if (!id && o.photoOnly) return { id: 0, fileId: '' }   // jamais de texte sans la photo
  if (!id) { fileId = ''; o = { ...o, en: noCredit(o.en), fr: noCredit(o.fr) }; id = Number((await tg(token, 'sendMessage', { chat_id: chatId, text: noCredit(text), disable_web_page_preview: true, ...extra }))?.message_id) || 0 }
  if (id && o.en && o.fr) await db('news_i18n', { method: 'POST', body: JSON.stringify({ chat_id: chatId, message_id: id, en: o.en, fr: o.fr, html }) }, 'resolution=merge-duplicates,return=minimal')
  return { id, fileId }
}

// -- Messages prives du owner -----------------------------------
export function xRow(text: string): any[] {
  const x = { text: '📤 Publier sur X', url: 'https://twitter.com/intent/tweet?text=' + encodeURIComponent(text) }
  return text.length <= 256 ? [{ text: '📋 Copier', copy_text: { text } }, x] : [x]
}
export async function dmOwner(token: string, text: string, keyboard?: any[][]): Promise<void> {
  await tg(token, 'sendMessage', { chat_id: OWNER_ID, text, disable_web_page_preview: true, ...(keyboard ? { reply_markup: { inline_keyboard: keyboard } } : {}) })
}

// -- Brouillons a valider ---------------------------------------
//  L'image est envoyee au owner ; Telegram la garde et nous rend un file_id,
//  reutilise tel quel a la publication -> aucun stockage Supabase.
export interface Draft {
  en: string; fr: string; threadId: number; photo: Photo
  html?: boolean; home?: Lang; pin?: boolean
  logSlot?: string; logText?: string      // journal anti-doublon, ecrit a la publication
  visual?: boolean                        // image generee (classement) : fait partie du message
  label: string
  note?: string                           // remarque pour le owner, dans l'apercu seulement
  xPost?: boolean                         // post X (/x) : le francais d'abord, boutons de xKeyboard
  sources?: Source[]                      // pages trouvees, pour chercher une image ensuite (« Ajout média »)
  textOnly?: boolean                      // message sans photo par nature
  everywhere?: boolean                    // publie aussi sur Threads, X et Facebook
}
// Boutons sous l'apercu d'un post X (/x). media : ce qui partira avec lui (photo_file_id du brouillon).
export function xKeyboard(id: number, fr: string, media = ''): any[][] {
  const text = stripTags(noCredit(fr)), add = { text: media ? '🔄 Changer le média' : '🖼️ Ajout média', callback_data: 'xm:ask:' + id }
  const what = !media ? '' : ', avec ' + (media.startsWith('video:') ? 'la vidéo' : media.startsWith('animation:') ? 'le GIF' : 'la photo')
  return [[{ text: media ? '🚀 X seulement' + what : '🚀 Publier sur X seulement', callback_data: 'pd:x:' + id }],
    [{ text: media ? '🌐 Partout' + what : '🌐 Publier partout', callback_data: 'pd:' + (media ? 'aimg:' : 'atxt:') + id }],
    text.length <= 256 ? [{ text: '📋 Copier', copy_text: { text } }, add] : [add],
    [{ text: '❌ Annuler', callback_data: 'pd:no:' + id }]]
}
// Ajoute (ou retire, media vide) le media d'un post X, puis renvoie l'apercu en bas du chat avec ses nouveaux
// boutons ; l'ancien (message) disparait. false = post deja publie ou annule.
export async function setMedia(token: string, id: number, message: number, media: string, credit = ''): Promise<boolean> {
  const at = 'publish_drafts?id=eq.' + id + '&claimed_at=is.null', res = await db(at + '&select=en,fr'), d = res ? (await res.json())[0] : null
  if (!d) return false
  const text = { en: d.en && withCredit(noCredit(d.en), credit), fr: withCredit(noCredit(d.fr), credit) }
  const saved = await db(at, { method: 'PATCH', body: JSON.stringify({ photo_file_id: media || null, ...text }) }, 'return=representation')
  if (!saved || !(await saved.json()).length) return false
  const reply_markup = { inline_keyboard: xKeyboard(id, d.fr, media) }
  if (await tg(token, 'copyMessage', { chat_id: OWNER_ID, from_chat_id: OWNER_ID, message_id: message, reply_markup })) await tg(token, 'deleteMessage', { chat_id: OWNER_ID, message_id: message })
  else await tg(token, 'sendMessage', { chat_id: OWNER_ID, parse_mode: 'HTML', disable_web_page_preview: true, text: '<b>Aperçu — 📤 Post X</b>\n\n' + noCredit(d.fr), reply_markup })
  return true
}
export async function sendDraft(token: string, d: Draft): Promise<boolean> {
  const html = d.html !== false
  const fits = Math.max(stripTags(d.en).length, stripTags(d.fr).length) <= 1024
  const sent = (d.photo && fits) ? await sendPhoto(token, OWNER_ID, d.photo, '🖼️ ' + d.label) : { id: 0, fileId: '' }
  const res = await db('publish_drafts', { method: 'POST', body: JSON.stringify({
    en: d.en, fr: d.fr, html, home: d.home || 'en', thread_id: d.threadId, photo_file_id: sent.fileId || null,
    pin: !!d.pin, log_slot: d.logSlot || null, log_text: d.logText || null, sources: d.sources?.length ? d.sources.slice(0, 12) : null,
  }) }, 'return=representation')
  const id = res ? (await res.json())?.[0]?.id : 0
  if (!id) { await dmOwner(token, '⚠️ ' + d.label + ' : brouillon non enregistré, réessaie.'); return false }
  const kb: any[][] = d.xPost ? xKeyboard(id, d.fr) : []
  const all = d.everywhere ? 'a' : '', where = d.everywhere ? ' partout' : ''   // pd:aimg / pd:atxt = tous les canaux
  if (!d.xPost) {
    if (sent.fileId) kb.push([{ text: d.visual ? '✅ Publier' : '🖼️ Publier' + where + ' avec image', callback_data: 'pd:' + all + 'img:' + id }])
    if (!sent.fileId || !d.visual) kb.push([{ text: d.textOnly ? '🌐 Publier' + where : '📝 Publier' + where + ' sans image', callback_data: 'pd:' + all + 'txt:' + id }])
    kb.push(xRow(stripTags(noCredit(d.en))), [{ text: '❌ Annuler', callback_data: 'pd:no:' + id }])
  }
  const plain = (s: string) => html ? s : s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  const note = (!d.visual && !d.textOnly && !d.xPost && !sent.fileId ? '\n\n<i>Pas de photo d\'article exploitable cette fois.</i>' : '') + (d.note ? '\n\n<i>' + d.note.replace(/&/g, '&amp;').replace(/</g, '&lt;') + '</i>' : '')
  const body = d.xPost ? plain(d.fr) + (d.en ? '\n\n———\n\n🇬🇧 Version pour Telegram :\n' + plain(d.en) : '') : '🇬🇧 ' + plain(d.en) + '\n\n———\n\n🇫🇷 ' + plain(d.fr)
  const ok = await tg(token, 'sendMessage', { chat_id: OWNER_ID, parse_mode: 'HTML', disable_web_page_preview: true,
    text: '<b>Aperçu — ' + d.label + '</b>\n\n' + body + note, reply_markup: { inline_keyboard: kb } })
  return !!ok
}
