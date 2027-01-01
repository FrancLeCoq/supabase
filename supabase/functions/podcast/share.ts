// ================================================================
//  podcast/share.ts — envoi d'un podcast dans les sujets Telegram du Chicken Coop : un lecteur par langue, les sujets
//  developpes, la mention des voix IA et le lien du site. Les canaux sont dans PLACES, le choix dans /podcast, Auto.
// ================================================================
import { esc, tfetch } from '../_shared/ai.ts'
import { fileUrl, PLACES, type Podcast, POINTS } from '../_shared/podcast.ts'
import { COOP_CHAT_ID, tg } from '../_shared/publish.ts'

const SITE = 'https://franclecoq.github.io/', NL = '\n', FLAG = { fr: '🇫🇷', en: '🇬🇧' }, MARK = { morning: '🌅', midday: '☀️', evening: '🌙', special: '🎙️' }
const bytes = async (url: string) => { const res = await tfetch(url, {}, 25000).catch(() => null); return res?.ok ? await res.arrayBuffer() : null }
const nameOf = (p: Podcast, lang: 'fr' | 'en') => p.kind === 'special' ? p[lang].title || '' : POINTS[p.kind][lang]
function caption(p: Podcast, lang: 'fr' | 'en', last: boolean): string {
  const s = p[lang], list = s.topics?.length ? s.topics.map((t) => '• ' + esc(t)).join(NL) : esc(s.summary || '')
  return FLAG[lang] + ' <b>' + MARK[p.kind] + ' ' + esc(nameOf(p, lang)) + '</b>' + NL + list + (last ? NL + NL + '🌐 <a href="' + SITE + '">franclecoq.github.io</a> · <i>Voix IA / AI voices</i>' : '')
}
// Rend les messages envoyes, pour pouvoir les retirer.
export async function share(p: Podcast, nets: number, token: string): Promise<{ sent: { chat: number; ids: number[] }[]; missed: string[] }> {
  const places = PLACES.filter((x) => nets & x.bit), sent: { chat: number; ids: number[] }[] = [], missed: string[] = []; if (!places.length) return { sent, missed }
  const [fr, en, cover] = await Promise.all([bytes(fileUrl(p.fr.audio)), bytes(fileUrl(p.en.audio)), bytes(SITE + 'img/podcast.jpg')]), sound = { fr, en }
  const day = new Date(p.publish_at || Date.now()), on = (lang: 'fr' | 'en') => day.toLocaleDateString(lang === 'fr' ? 'fr-FR' : 'en-GB', { timeZone: 'Europe/Paris', day: 'numeric', month: 'long' })
  for (const place of places) {
    const langs = place.langs.filter((l) => sound[l]), form = new FormData()
    if (!langs.length) { missed.push(place.name); continue }
    const extra = (l: 'fr' | 'en') => ({ caption: caption(p, l, l === langs[langs.length - 1]), parse_mode: 'HTML', duration: p[l].seconds, title: nameOf(p, l) + (p.kind === 'special' ? '' : ' · ' + on(l)), performer: 'Le Coq Français', ...(cover ? { thumbnail: 'attach://cover' } : {}) })
    form.append('chat_id', String(COOP_CHAT_ID)); if (place.threadId) form.append('message_thread_id', String(place.threadId))
    if (cover) form.append('cover', new Blob([cover], { type: 'image/jpeg' }), 'cover.jpg')
    for (const l of langs) form.append(langs.length > 1 ? l : 'audio', new Blob([sound[l]!], { type: 'audio/mpeg' }), 'le-coq-francais-' + l + '.mp3')
    if (langs.length > 1) form.append('media', JSON.stringify(langs.map((l) => ({ type: 'audio', media: 'attach://' + l, ...extra(l) }))))
    else for (const [k, v] of Object.entries(extra(langs[0]))) form.append(k, String(v))
    const r = await tg(token, langs.length > 1 ? 'sendMediaGroup' : 'sendAudio', form, 1, 45000), ids = [r].flat().map((m: any) => Number(m?.message_id)).filter(Boolean)
    if (ids.length) sent.push({ chat: COOP_CHAT_ID, ids }); else missed.push(place.name)
  }
  return { sent, missed }
}
export async function unshare(p: Podcast, token: string): Promise<void> {
  for (const s of p.sent || []) await tg(token, 'deleteMessages', { chat_id: s.chat, message_ids: s.ids })
}
