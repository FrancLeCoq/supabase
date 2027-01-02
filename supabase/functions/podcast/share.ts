// ================================================================
//  podcast/share.ts — envoi d'un podcast dans les sujets Telegram du Chicken Coop : un seul message court, avec le bouton
//  de traduction des actus et un bouton par langue, qui ouvre l'episode sur le site. Les canaux sont dans PLACES, le choix dans /podcast.
// ================================================================
import { esc } from '../_shared/ai.ts'
import { fileUrl, PLACES, type Podcast, POINTS } from '../_shared/podcast.ts'
import { COOP_CHAT_ID, type Lang, postI18n, tg } from '../_shared/publish.ts'

const NL = '\n', MARK = { morning: '🌅', midday: '☀️', evening: '🌙', special: '🎙️' }
// Ouvre la fenetre d'ecoute du site, dans cette langue (js/podcast.js).
export const listenUrl = (id: number, lang: Lang) => 'https://franclecoq.github.io/?ecouter=' + id + '&lang=' + lang
export const dayOf = (p: Podcast, lang: Lang) => new Date(p.publish_at || Date.now()).toLocaleDateString(lang === 'fr' ? 'fr-FR' : 'en-GB', { timeZone: 'Europe/Paris', day: 'numeric', month: 'long' })
// Un point du jour : son nom et ses sujets. Un podcast du owner : son titre et son resume.
export function words(p: Podcast, lang: Lang): string {
  const s = p[lang], list = p.kind !== 'special' && s.topics?.length ? s.topics.map((t) => '• ' + esc(t)).join(NL) : esc(s.summary || '')
  return MARK[p.kind] + ' <b>' + esc(p.kind === 'special' ? s.title || '' : POINTS[p.kind][lang]) + '</b>' + (p.kind === 'special' ? '' : ' · ' + dayOf(p, lang)) + NL + NL + list
}
const length = (s = 0) => s < 60 ? s + ' s' : Math.floor(s / 60) + ' min' + (s % 60 ? ' ' + String(s % 60).padStart(2, '0') : '')
const post = (p: Podcast, lang: Lang) => words(p, lang) + NL + NL + '<i>🎧 ' + length(p[lang].seconds) + ' · ' + (lang === 'fr' ? 'voix IA' : 'AI voices') + '</i>'
const LISTEN = (id: number) => [[{ text: '🇫🇷 Podcast FR', url: listenUrl(id, 'fr') }, { text: '🇬🇧 Podcast EN', url: listenUrl(id, 'en') }]]

// Rend les messages envoyes, pour pouvoir les retirer. offSite : le podcast est deja dans le fil du site, son message n'y va pas.
export async function share(p: Podcast, nets: number, token: string): Promise<{ sent: { chat: number; ids: number[] }[]; missed: string[] }> {
  const sent: { chat: number; ids: number[] }[] = [], missed: string[] = []
  for (const place of PLACES.filter((x) => nets & x.bit && !x.net)) {
    const photo = p.kind === 'special' ? p[place.home].photo : ''
    const { id } = await postI18n(token, { threadId: place.threadId, photo: photo ? { url: fileUrl(photo) } : null, home: place.home, en: post(p, 'en'), fr: post(p, 'fr'), rows: LISTEN(p.id), offSite: true })
    if (id) sent.push({ chat: COOP_CHAT_ID, ids: [id] }); else missed.push(place.name)
  }
  return { sent, missed }
}
export async function unshare(p: Podcast, token: string): Promise<void> {
  for (const s of p.sent || []) await tg(token, 'deleteMessages', { chat_id: s.chat, message_ids: s.ids })
}
