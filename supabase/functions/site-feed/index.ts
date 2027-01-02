// ================================================================
//  site-feed — fil d'actu public du site web. Lecture seule.
//
//  GET [?after=<date ISO>] -> { items: [{ id, rubrique, le, lien, fr, en, media, photo?, video?, ratio? }], chars }   chars : longueur des actus, reglee par le owner
//  GET ?reveil=1 -> { podcasts } seulement, avec celui qui sort dans le quart d'heure : le reveil de l'appli (7h00) n'attend pas la minute pile.
//  GET ?hot=1 -> les actus du General du Golden Rooster (texte seul) : le site
//  les demande apres confirmation des 18 ans, et les range a part. Un titre trop
//  cru (CRU) reste sur Telegram. Hot Wings n'est jamais repris : ses messages ne
//  se comprennent qu'avec leur photo, que Telegram garde pour lui.
//  Les 72 dernieres heures, du plus recent au plus ancien ; avec after :
//  seulement ce qui est plus recent. La suite se lit sur Telegram.
//  media : 'photo', 'video' ou ''. photo : { fr, en }, l'image avec son titre dans
//  chaque langue (celle de la video sinon) ; video : son adresse ; ratio : hauteur /
//  largeur. Ces adresses ne durent que quelques heures : toutes les 10 minutes, le
//  depot du site en garde une copie sur GitHub (branche medias), effacee a 72 h.
//  Un message supprime sur Telegram disparait d'ici en dix minutes environ, ou
//  en une minute par /delete, qui peut aussi le retirer du site seul (off_site).
//
//  podcasts : ceux des 72 h, prets et a l'heure : { id, kind, le, fr, en }, chaque langue avec title, summary, topics?, audio, seconds, photo?.
//  kind : 'morning', 'midday', 'evening' (points du jour) ou 'special' (/podcast, montre dans le fil).
//
//  Les tables restent fermees au public. Ne sort d'ici que :
//    * les rubriques de RUBRIQUES, chacune dans son groupe : un slot du Golden
//      Rooster n'est lu que la-bas, et ne sort qu'avec ?hot=1 ;
//    * rien d'autre. ECARTES sert a reconnaitre les posts adultes du owner pour
//      ne pas les attribuer a une rubrique ; un slot inconnu est ignore.
//  La rubrique vient de daily_news_log, le texte de news_i18n. Le journal
//  est ecrit juste apres l'envoi Telegram : on les rapproche par l'heure.
// ================================================================
import { fileUrl, onSite, podcasts } from '../_shared/podcast.ts'
import { COOP_CHAT_ID, db } from '../_shared/publish.ts'
import { newsChars } from '../_shared/settings.ts'
import { photoLink } from '../_shared/social.ts'
import { TOPICS } from '../_shared/topics.ts'

const HOURS = 72   // comme le nettoyage de nuit (news_i18n) et js/actu.js du site
const RUBRIQUES: Record<string, { slots: string[]; threadId: number; prive?: boolean }> = {
  world: { slots: ['wr_morning', 'wr_eco', 'wr_midday', 'wr_tech', 'wr_evening', 'wr_demand'], threadId: 1489 },
  french: { slots: ['fr_morning', 'fr_eu', 'fr_evening', 'fr_demand', 'people'], threadId: 2290 },
  f1: { slots: ['racing_f1_news'], threadId: 1631 },
  motogp: { slots: ['racing_gp_news'], threadId: 2259 },
  crypto: { slots: ['morning', 'midday', 'evening'], threadId: 1490 },
  francis: { slots: ['post', 'x_post'], threadId: -1 },   // posts du owner : sujet inconnu du journal, lien sans sujet
  golden: { slots: ['hot'], threadId: 0, prive: true },
}
const ECARTES = ['post_hot', 'hot_wings']
const CRU = /\b(anale?s?|sodom\w*|fella\w*|blow ?jobs?|creampies?|gang ?bangs?|cum|cumshots?|cumming|squirt\w*|orgas?m\w*|spank\w*|fess\w*|step ?-?(mom|sis|son|dad|bro|daughter|mother|sister|brother)\w*|belle-(mère|sœur|fille)|famil\w*|teens?|ados?|adolescen\w*|school\w*|lycée\w*|étudiante?s?|viols?|viol(er|é|ée|és|ées)|rapes?|raped)(?![\wàâéèêëîïôûç])/i
const SLOT = new Map(Object.entries(RUBRIQUES).flatMap(([name, r]) => r.slots.map((s) => [s, name] as const)))
const GROUP = 'https://t.me/LeCoqFrancis/'
const GOLDEN = TOPICS.find((t) => t.chatId)!
const LINK = new Map(TOPICS.filter((t) => !t.chatId).map((t) => [t.threadId, t.link]))

interface Media { media: string; photo?: { fr: string; en: string }; video?: string; ratio?: number }
interface Item extends Media { id: number; rubrique: string; le: string; lien: string; fr: string; en: string }
const GAP_MS = 20000      // ecart maximal entre l'envoi et le journal (moins d'une seconde en pratique)
const CACHE_MS = 60000    // une seule lecture de la base par minute, quel que soit le nombre de visiteurs
const CHECK_MS = 600000   // chaque message est relu sur Telegram toutes les 10 minutes
const checked = new Map<number, { at: number; media: Media | null }>()   // null = supprime
// Podcasts visibles. Base muette : la derniere liste connue.
interface Heard { id: number; kind: string; le: string; fr: Record<string, unknown>; en: Record<string, unknown> }
const SOON_MS = 900000
let shows: { at: number; list: Heard[] } = { at: 0, list: [] }
async function onAir(): Promise<Heard[]> {
  if (Date.now() - shows.at < CACHE_MS) return shows.list
  const list = (await podcasts(onSite() + '&publish_at=lte.' + encodeURIComponent(new Date(Date.now() + SOON_MS).toISOString()) + '&select=id,kind,publish_at,fr,en&order=publish_at.desc&limit=80')).map((p) => {
    const side = (s: typeof p.fr) => ({ title: s.title, summary: s.summary, seconds: s.seconds, ...(s.topics?.length ? { topics: s.topics } : {}), audio: fileUrl(s.audio), ...(s.photo ? { photo: fileUrl(s.photo) } : {}) })
    return { id: p.id, kind: p.kind, le: p.publish_at!, fr: side(p.fr), en: side(p.en) }
  })
  shows = { at: Date.now(), list }
  return list
}
let cache: { at: number; items: Item[] } | null = null, chars = 0

// Adresses de l'image et de la video dans la page du message : uniquement chez Telegram.
function seen(media: string, page: string, image: string, box: string): Media {
  const CDN = /^https:\/\/[\w.-]+\.(telesco\.pe|telegram-cdn\.org|cdn-telegram\.org)\//, after = (mark: string) => page.slice(Math.max(0, page.indexOf(mark))).slice(0, 1500), safe = (u?: string) => u && CDN.test(u) ? u.replace(/&amp;/g, '&') : ''
  const still = safe(after(image).match(/background-image:url\('([^']+)'\)/)?.[1]), clip = media === 'video' ? safe(page.match(/<video[^>]* src="([^"]+)"/)?.[1]) : '', tall = Number(after(box).match(/padding-top:([\d.]+)%/)?.[1]) / 100
  return { media, ...(still ? { photo: { fr: still, en: still } } : {}), ...(clip ? { video: clip } : {}), ...(tall > 0.1 && tall < 4 ? { ratio: Math.round(tall * 1000) / 1000 } : {}) }
}

// La page publique du message dit s'il existe encore et ce qu'il porte. Pas de reponse claire : undefined, on ne change rien.
async function onTelegram(id: number): Promise<Media | null | undefined> {
  const known = checked.get(id)
  if (known && Date.now() - known.at < CHECK_MS) return known.media
  try {
    const r = await fetch(GROUP + id + '?embed=1', { signal: AbortSignal.timeout(3000) })
    const page = r.ok ? await r.text() : ''
    const media = page.includes('Post not found') && page.includes('tgme_widget_message_error') ? null
      : !page.includes('tgme_widget_message_bubble') ? undefined
      : page.includes('tgme_widget_message_video_player') ? seen('video', page, 'tgme_widget_message_video_thumb', 'tgme_widget_message_video_wrap')
      : page.includes('tgme_widget_message_photo_wrap') ? seen('photo', page, 'tgme_widget_message_photo_wrap', 'tgme_widget_message_photo"') : { media: '' }
    if (media !== undefined) checked.set(id, { at: Date.now(), media })
    return media === undefined ? known?.media : media
  } catch { return known?.media }
}

async function load(): Promise<Item[] | null> {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.items
  const since = encodeURIComponent(new Date(Date.now() - HOURS * 3600000).toISOString())
  const [logRes, textRes, size] = await Promise.all([
    db('daily_news_log?created_at=gte.' + since + '&slot=in.(' + [...SLOT.keys(), ...ECARTES].join(',') + ')&select=slot,image_url,created_at&order=created_at.desc'),
    db('news_i18n?chat_id=in.(' + COOP_CHAT_ID + ',' + GOLDEN.chatId + ')&created_at=gte.' + since + '&off_site=is.false&select=chat_id,html,message_id,en,fr,photos,created_at&order=created_at.desc'),
    newsChars(),
  ])
  chars = size
  if (!logRes || !textRes) return cache?.items ?? null
  const log: { slot: string; image_url: string | null; created_at: string }[] = await logRes.json()
  const texts: { chat_id: number; html: boolean; message_id: number; en: string; fr: string; photos?: { fr: string; en: string } | null; created_at: string }[] = await textRes.json()
  const items: Item[] = []
  for (const t of texts) {
    // Le premier journal ecrit apres ce message est le sien (log va du plus recent au plus ancien).
    const at = Date.parse(t.created_at), l = log.findLast((x) => Date.parse(x.created_at) >= at)
    const rubrique = l && Date.parse(l.created_at) - at <= GAP_MS ? SLOT.get(l.slot) : undefined
    const prive = Number(t.chat_id) === GOLDEN.chatId
    if (!t.en || !t.fr || !l || !rubrique || prive !== !!RUBRIQUES[rubrique].prive || (!prive && !t.html)) continue
    if (prive && (CRU.test(t.fr) || CRU.test(t.en))) continue
    const texte = (x: string) => t.html ? x : x.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    items.push({ id: t.message_id, rubrique, le: t.created_at, fr: texte(t.fr), en: texte(t.en),
      lien: (prive ? GOLDEN.link : LINK.get(RUBRIQUES[rubrique].threadId) || GROUP) + t.message_id,
      media: !prive && l.image_url ? 'photo' : '' })
  }
  const seenThere = await Promise.all(items.map((i) => i.rubrique === 'golden' ? undefined : onTelegram(i.id)))   // un groupe prive n'a pas de page publique
  // Notre photo, dans la langue du visiteur, passe avant celle de la page Telegram.
  const ours = new Map(texts.filter((t) => t.photos).map((t) => [t.message_id, t.photos!]))
  const links = await Promise.all(items.map(async (i, n) => {
    const p = i.rubrique !== 'golden' && seenThere[n] !== null && seenThere[n]?.media !== 'video' ? ours.get(i.id) : undefined
    return p ? { media: 'photo', photo: { fr: await photoLink(p.fr), en: await photoLink(p.en) } } : {}
  }))
  const kept = items.map((i, n) => ({ ...i, ...seenThere[n], ...links[n] }))
    .filter((_, n) => seenThere[n] !== null)
    .filter((i, n, all) => all.findIndex((x) => x.fr === i.fr) === n)   // un post envoye dans plusieurs sujets n'apparait qu'une fois
  for (const id of checked.keys()) if (!items.some((i) => i.id === id)) checked.delete(id)
  cache = { at: Date.now(), items: kept }
  return kept
}

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, Authorization, apikey' }
Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'GET') return Response.json({ error: 'method' }, { status: 405, headers: CORS })
  const q = new URL(req.url).searchParams, headers = { ...CORS, 'Cache-Control': 'public, max-age=60' }
  if (q.get('reveil') === '1') return Response.json({ podcasts: await onAir() }, { headers })
  const [items, all] = await Promise.all([load(), onAir()]), heard = all.filter((p) => Date.parse(p.le) <= Date.now())
  if (!items) return Response.json({ error: 'unavailable' }, { status: 503, headers: CORS })
  const hot = q.get('hot') === '1', after = Date.parse(q.get('after') || '')
  const chosen = items.filter((i) => (i.rubrique === 'golden') === hot && !(Date.parse(i.le) <= after))
  return Response.json({ items: chosen, chars, ...(hot ? {} : { podcasts: heard }) },
    { headers })
})
