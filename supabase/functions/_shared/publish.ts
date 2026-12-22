// ================================================================
//  _shared/publish.ts — envois Telegram, journal et brouillons.
// ================================================================
import { stripTags, tfetch } from './ai.ts'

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

export interface Topic { slot: string; summary: string; image_url: string | null }
// slotFilter = filtre PostgREST ("like.wr_*", "in.(a,b)"...). Sans hours : jour en cours.
export async function recentTopics(slotFilter: string, hours?: number): Promise<Topic[]> {
  const since = hours ? 'created_at=gte.' + encodeURIComponent(new Date(Date.now() - hours * 3600000).toISOString()) : 'day=eq.' + today()
  const res = await db('daily_news_log?' + since + '&slot=' + slotFilter + '&select=slot,summary,image_url&order=created_at')
  const rows = res ? await res.json() : []
  return (Array.isArray(rows) ? rows : []).filter((r: any) => r && r.summary)
}
export async function logTopic(slot: string, summary: string, imageUrl = ''): Promise<void> {
  await db('daily_news_log', { method: 'POST', body: JSON.stringify({ day: today(), slot, summary: summary.slice(0, 600), image_url: imageUrl || null }) })
}
// Marque l'ENVOI REEL pour le rapport quotidien.
export async function markSent(jobKey: string): Promise<void> {
  await db('automation_sent', { method: 'POST', body: JSON.stringify({ day: today(), job_key: jobKey }) }, 'resolution=merge-duplicates,return=minimal')
}

// -- Telegram ---------------------------------------------------
export async function tg(token: string, method: string, body: Record<string, any> | FormData): Promise<any> {
  try {
    const form = body instanceof FormData
    const res = await tfetch('https://api.telegram.org/bot' + token + '/' + method, form
      ? { method: 'POST', body }
      : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }, 25000)
    const data = await res.json()
    if (!data?.ok) { console.error('tg', method, JSON.stringify(data).slice(0, 200)); return null }
    return data.result
  } catch (e) { console.error('tg exception', method, String(e)); return null }
}
export interface Sent { id: number; fileId: string }
// extra : champs Telegram en plus (message_thread_id, reply_markup, parse_mode).
export async function sendPhoto(token: string, chatId: number, photo: Photo, caption: string, extra: Record<string, any> = {}): Promise<Sent> {
  if (!photo) return { id: 0, fileId: '' }
  let r: any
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
// Publie (photo + legende, sinon texte seul) et enregistre EN/FR pour la bascule.
export async function postI18n(token: string, o: { threadId: number; photo: Photo; home?: Lang; en: string; fr: string; html?: boolean; chatId?: number }): Promise<number> {
  const chatId = o.chatId ?? COOP_CHAT_ID, home = o.home || 'en', html = o.html !== false
  const text = home === 'fr' ? o.fr : o.en
  const extra: Record<string, any> = { reply_markup: { inline_keyboard: [langRow(home)] } }
  if (html) extra.parse_mode = 'HTML'
  if (o.threadId) extra.message_thread_id = o.threadId
  // Legende Telegram : 1024 caracteres max, dans LES DEUX langues.
  const fits = Math.max(stripTags(o.en).length, stripTags(o.fr).length) <= 1024
  let id = (o.photo && fits) ? (await sendPhoto(token, chatId, o.photo, text, extra)).id : 0
  if (!id) id = Number((await tg(token, 'sendMessage', { chat_id: chatId, text, disable_web_page_preview: true, ...extra }))?.message_id) || 0
  if (id) await db('news_i18n', { method: 'POST', body: JSON.stringify({ chat_id: chatId, message_id: id, en: o.en, fr: o.fr, html }) }, 'resolution=merge-duplicates,return=minimal')
  return id
}

// Creneau programme en echec (quota, Gemma surcharge...) : on la relance
// une minute plus tard (relais retry-later), 5 fois au maximum.
export async function retryLater(fn: string, body: Record<string, unknown>): Promise<void> {
  const n = Number(body.retry) || 0
  if (n >= 5) { console.error(fn, 'abandon apres 5 relances'); return }
  try {
    const res = await tfetch(Deno.env.get('SUPABASE_URL') + '/functions/v1/retry-later', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-cron-secret': Deno.env.get('CRON_SECRET') || '' },
      body: JSON.stringify({ fn, body: { ...body, retry: n + 1 } }),
    }, 15000)
    console.log(fn, 'relance', n + 1, 'HTTP', res.status)
  } catch (e) { console.error(fn, 'relance impossible', String(e)) }
}

// -- Copie pour X (owner) ---------------------------------------
export function xRow(text: string): any[] {
  const x = { text: '📤 Publier sur X', url: 'https://twitter.com/intent/tweet?text=' + encodeURIComponent(text) }
  return text.length <= 256 ? [{ text: '📋 Copier', copy_text: { text } }, x] : [x]
}
export async function dmOwner(token: string, text: string, keyboard?: any[][]): Promise<void> {
  await tg(token, 'sendMessage', { chat_id: OWNER_ID, text, disable_web_page_preview: true, ...(keyboard ? { reply_markup: { inline_keyboard: keyboard } } : {}) })
}
export const dmOwnerCopy = (token: string, text: string) => dmOwner(token, text, [xRow(text)])

// -- Brouillons a valider ---------------------------------------
//  L'image est envoyee au owner ; Telegram la garde et nous rend un file_id,
//  reutilise tel quel a la publication -> aucun stockage Supabase.
export interface Draft {
  en: string; fr: string; threadId: number; photo: Photo
  html?: boolean; home?: Lang; pin?: boolean
  logSlot?: string; logText?: string      // journal anti-doublon, ecrit a la publication
  visual?: boolean                        // image generee (classement) : fait partie du message
  xText?: string; label: string
}
export async function sendDraft(token: string, d: Draft): Promise<boolean> {
  const html = d.html !== false
  const fits = Math.max(stripTags(d.en).length, stripTags(d.fr).length) <= 1024
  const sent = (d.photo && fits) ? await sendPhoto(token, OWNER_ID, d.photo, '🖼️ ' + d.label) : { id: 0, fileId: '' }
  const res = await db('publish_drafts', { method: 'POST', body: JSON.stringify({
    en: d.en, fr: d.fr, html, home: d.home || 'en', thread_id: d.threadId, photo_file_id: sent.fileId || null,
    pin: !!d.pin, log_slot: d.logSlot || null, log_text: d.logText || null,
  }) }, 'return=representation')
  const id = res ? (await res.json())?.[0]?.id : 0
  if (!id) { await dmOwner(token, '⚠️ ' + d.label + ' : brouillon non enregistré, réessaie.'); return false }
  const kb: any[][] = []
  if (sent.fileId) kb.push([{ text: d.visual ? '✅ Publier' : '🖼️ Publier avec image', callback_data: 'pd:img:' + id }])
  if (!sent.fileId || !d.visual) kb.push([{ text: '📝 Publier sans image', callback_data: 'pd:txt:' + id }])
  kb.push(xRow(d.xText || stripTags(d.en)))
  kb.push([{ text: '❌ Annuler', callback_data: 'pd:no:' + id }])
  const plain = (s: string) => html ? s : s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  const note = (!d.visual && !sent.fileId) ? '\n\n<i>Pas de photo d\'article exploitable cette fois.</i>' : ''
  const ok = await tg(token, 'sendMessage', { chat_id: OWNER_ID, parse_mode: 'HTML', disable_web_page_preview: true,
    text: '<b>Aperçu — ' + d.label + '</b>\n\n🇬🇧 ' + plain(d.en) + '\n\n———\n\n🇫🇷 ' + plain(d.fr) + note, reply_markup: { inline_keyboard: kb } })
  return !!ok
}
