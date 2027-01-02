// ================================================================
//  podcast — les podcasts du site : trois points du jour, et ceux du owner (/podcast).
//  Body : { "kind": "morning" | "midday" | "evening" }  -> ouvre l'episode du jour (crons, 45 min avant l'heure)
//         { "id": 12 }        -> etape suivante de cet episode (cron podcast-steps, chaque minute)
//         { "clean": true }   -> efface les points de plus de 4 jours, les podcasts du owner de plus de deux mois, et leurs fichiers
//         { "kind": …, "now": true } -> visible des qu'il est pret
//         { "facts": "sujet" }  -> essai : rend les faits trouves sur un sujet, sans ouvrir d'episode
//         { "clip": 12, "tall": true }  -> essai : fabrique la video de cet episode (carree ou verticale), sans rien publier
//         { "post": 12 }      -> essai : le message Telegram de cet episode, chez le owner sans sonnerie, efface aussitot
//  Pret et a l'heure, un episode part aussi dans les canaux choisis (share.ts), une seule fois : colonne « sent ».
//  Pour un reseau, il lui faut une video : colonnes « clip » (carree) et « tall » (verticale, Instagram et TikTok), « wait » tant qu'elle est a faire, puis son fichier.
//  Un point du jour peut reprendre les sujets du precedent : il donne toujours les quatre actualites majeures (choix du owner).
//  Etapes : facts (presse), write (dialogue + controle), translate, photo (owner), voice_fr, voice_en. Elles s'enchainent tant que l'execution a le temps.
//  Un episode du owner s'arrete a « review » (il relit) puis a « listen » (il ecoute). Faits non confirmes : pas d'episode.
//  Securite : header x-cron-secret == CRON_SECRET.
// ================================================================
import { addPodcast, type Daily, dropFiles, films, filesOf, fileUrl, getPodcast, keepFile, KEPT, longestOf, NETS, patchPodcast, type Podcast, podcasts, podSettings, POINTS, TALL, wordsFor, wordsMost } from '../_shared/podcast.ts'
import { frTitle, enTitle, titled } from '../_shared/photo-title.ts'
import { pressEvents, pressPages, readPages } from '../_shared/press.ts'
import { off } from '../_shared/feeds.ts'
import { COOP_CHAT_ID, db, dmOwner, markSent, type Photo, quietPhoto, tg } from '../_shared/publish.ts'
import { quickSearch, type Source, stripTags, tfetch } from '../_shared/ai.ts'
import { checkSources } from '../_shared/article-image.ts'
import { showScript, showSound } from '../bot-handler/podcast.ts'
import { loadAccount } from '../_shared/social.ts'
import { makeClip } from './clip.ts'
import { check, repair, spoken, type Text, tighten, translate, wordsOf, write } from './script.ts'
import { onNets, share, trial } from './share.ts'
import { mix, secondsOf, speak, toMp3 } from './sound.ts'

const NL = String.fromCharCode(10), TRIES = 24
// Le temps se compte depuis le demarrage de l'execution : Supabase la coupe a 150 s.
const BORN = Date.now(), LIFE = 145000
const NEED: Record<string, number> = { facts: 75000, write: 100000, photo: 90000, translate: 70000, voice_fr: 80000, voice_en: 80000 }
const parisDay = (d = new Date(Date.now())) => d.toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' })
// « 18:30 » a Paris, aujourd'hui.
function atParis(hour: string): string {
  const day = parisDay()
  for (const z of ['+01:00', '+02:00']) { const d = new Date(day + 'T' + hour + ':00' + z); if (d.toLocaleTimeString('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' }) === hour) return d.toISOString() }
  return new Date().toISOString()
}

// Ce que raconte la presse : monde et France, articles ouverts ; puis nos actus des douze dernieres heures, deja controlees.
async function dayFacts(trace: string[]): Promise<string> {
  const [world, france, ours] = await Promise.all([
    pressEvents({ beat: 'world', brief: 'the news of the day for a French audience: the biggest stories in the world.', count: 4 }, [], 1),
    pressEvents({ beat: 'france', brief: 'the news of the day in France: the biggest national stories.', count: 3 }, [], 1),
    db('news_i18n?chat_id=eq.' + COOP_CHAT_ID + '&html=is.true&off_site=is.false&created_at=gte.' + encodeURIComponent(new Date(Date.now() - 12 * 3600000).toISOString()) + '&select=en&order=created_at.desc&limit=14').then((r) => r?.json()).catch(() => null),   // lu aussitot : la reponse expire pendant que la presse travaille
  ])
  trace.push(...world.trace.slice(0, 1), ...france.trace.slice(0, 1))
  const posts: { en: string }[] = ours || []
  const short = (t: string) => t.split(NL).map((l) => l.slice(0, 1200)).join(NL)   // l'essentiel d'un article est dans ses premieres lignes
  const press = [world.found && 'WORLD' + NL + short(world.found.text), france.found && 'FRANCE' + NL + short(france.found.text)].filter(Boolean)
  if (!press.length) return ''
  return [...press, 'OTHER STORIES OF THE DAY, ALREADY VERIFIED:', ...posts.map((p) => '- ' + stripTags(p.en).replace(/\n+/g, ' ').slice(0, 320))].join(NL + NL).slice(0, 30000)
}

// Sujet du owner : ses liens et ses notes d'abord, puis la presse et Google. La premiere ligne garde les articles, pour la photo.
const LINKS = /https?:\/\/[^\s<>"]+/g
async function subjectFacts(subject: string, trace: string[]): Promise<string> {
  const links = (subject.match(LINKS) || []).slice(0, 4), words = subject.replace(LINKS, '').trim(), head = words.slice(0, 300) || 'the linked articles'
  const ask = 'Collect the verified facts a three-minute radio segment needs on this subject, and above all the answers to its questions if it has any: ' + (words.slice(0, 1500) || head) + NL + 'The request above also describes the show itself (tone, two speakers, ending): ignore that part, somebody else writes the show. You only supply dry facts: no dialogue, no exclamation, no opinion, and no quotation unless a source prints those exact words.' + NL + 'Give 12 to 18 short factual lines: what, who, where, exact dates and figures, causes, consequences, what comes next, and who says it. Prefer the newest state of the facts. If the sources hold nothing reliable, reply exactly: NONE'
  const [own, near, web] = await Promise.all([links.length ? readPages(head, links) : null, links.length || words.length < 12 ? [] : pressPages(words, trace), links.length && words.length < 12 ? null : quickSearch(ask, 'demand', 0.3, 0, false, 55000, trace)])
  const press = near.length ? await readPages(head, near.slice(0, 5).map((n) => n.uri)) : null, found = web && !/^\W*NONE/.test(web.text) ? web : null
  const sources = [...(own?.sources || []), ...(press?.sources || []), ...(found?.sources || [])].map((s: Source) => s.uri).slice(0, 8)
  const text = [own?.text, found && 'FACTS FOUND BY GOOGLE SEARCH:' + NL + found.text, press && 'PRESS ARTICLES, some may be about something else (ignore those):' + NL + press.text, words.length > 250 && 'NOTES FROM THE EDITOR (to be trusted):' + NL + words].filter(Boolean)
  return own || found || words.length > 250 ? ['SOURCES ' + sources.join(' '), ...text].join(NL + NL).slice(0, 36000) : ''
}
// Image du podcast : celle d'un article, sinon une photo libre, avec le titre dans chaque langue. Sans photo, le podcast part quand meme.
async function picture(p: Podcast, trace: string[]): Promise<{ fr: string; en: string }> {
  const token = Deno.env.get('BOT_TOKEN') || '', none = { fr: '', en: '' }, title = p.fr.title || '', summary = p.fr.summary || ''
  const sources = (p.facts.match(/^SOURCES (.*)/)?.[1] || '').split(' ').filter(Boolean).map((uri) => ({ uri, title: '' }))
  const shot = (await checkSources({ text: p.facts.slice(0, 3000), sources, model: 'podcast', trace }, { en: '', fr: title + ' ' + summary, item: { head: title, summary } }, BORN + LIFE - 30000 - Date.now(), true, false, 400)).picture
  if (!shot) return none
  const keep = async (photo: Photo, lang: string) => {   // Telegram en fait un JPEG leger
    const file = photo ? await quietPhoto(token, photo) : '', found = file ? await tg(token, 'getFile', { file_id: file }) : null
    const res = found?.file_path ? await tfetch('https://api.telegram.org/file/bot' + token + '/' + found.file_path, {}, 20000).catch(() => null) : null
    return res?.ok ? await keepFile(p.id, lang, 'jpg', new Uint8Array(await res.arrayBuffer())) : ''
  }
  const tag = { fr: title, en: p.en.title || '' }, [fr, en] = await titled(token, shot, [frTitle(tag), enTitle(tag)], shot.credit || '')
  return { fr: await keep(fr || shot, 'fr'), en: await keep(en || shot, 'en') }
}

type Patch = Partial<Podcast>
async function step(p: Podcast, trace: string[]): Promise<Patch | null> {
  const until = BORN + LIFE - 8000, set = await podSettings(), news = p.kind !== 'special', longest = longestOf(p, set), limit = wordsMost(longest, news)
  if (p.status === 'facts') { const facts = p.kind === 'special' ? await subjectFacts(p.subject, trace) : await dayFacts(trace); return facts ? { facts, status: 'write' } : null }
  if (p.status === 'write') {
    let s = p.fr.script && !p.note ? { topics: [], ...p.fr } as Text : await write(p, until - 20000, trace, p.note, limit)
    if (!s) return null
    const most = Math.min(limit, Math.round(wordsFor(p.target, news) * 1.12))
    if (wordsOf(s.script) > most) s = await tighten(s, most - 10, p.kind, until - 15000, trace)
    trace.push(wordsOf(s.script) + ' mots')
    if (wordsOf(s.script) > limit) return { note: 'dialogue trop long, ' + wordsOf(s.script) + ' mots', fr: {} }
    if (until - Date.now() < 30000) return { fr: { ...p.fr, ...s }, note: '' }   // le controle aura une execution neuve
    let errors = await check(s, p.facts, until, trace)
    if (errors) { trace.push('a corriger : ' + errors); const fixed = await repair(s, errors, p.kind, until - 10000, trace); if (!fixed) return { note: errors, fr: {} }; s = fixed; errors = await check(s, p.facts, until, trace) }
    if (errors) { trace.push('encore : ' + errors); return { note: errors, fr: {} } }
    if (errors === null) return { fr: { ...p.fr, ...s }, note: '' }   // ecrit, pas encore controle : l'etape recommence au controle
    return { fr: { ...p.fr, ...s }, note: '', status: p.kind === 'special' ? 'review' : 'translate' }
  }
  if (p.status === 'translate') { const en = await translate(p.fr, p.kind, until, trace); return en ? { en: { ...p.en, ...en }, status: p.kind === 'special' && !p.fr.photo ? 'photo' : 'voice_fr' } : null }
  if (p.status === 'photo') { const photo = await picture(p, trace).catch((e) => { trace.push('photo ' + String(e).slice(0, 80)); return { fr: '', en: '' } }); return { fr: { ...p.fr, photo: photo.fr }, en: { ...p.en, photo: photo.en }, status: 'voice_fr' } }
  const lang = p.status === 'voice_fr' ? 'fr' : 'en', side = p[lang], turns = spoken(p, lang, set)
  let voice = await speak(turns, lang, trace, set.duo, news); if (!voice) return null
  let sound = mix(voice, turns, news)
  if (secondsOf(sound) > longest && until - Date.now() > 45000) { trace.push(secondsOf(sound) + ' s, trop long : redit plus vite'); voice = await speak(turns, lang, trace, set.duo, news, true); if (voice) { const again = mix(voice, turns, news); if (again.length < sound.length) sound = again } }
  const audio = await keepFile(p.id, lang, 'mp3', await toMp3(sound)); if (!audio) return null
  trace.push(lang + ' ' + secondsOf(sound) + ' s')
  return { [lang]: { ...side, audio, seconds: secondsOf(sound) }, status: lang === 'fr' ? 'voice_en' : p.kind === 'special' ? 'listen' : 'ready' }
}

let spoke = false   // une voix par execution : le calcul du son prend presque tout le temps processeur offert
async function run(id: number): Promise<void> { while (await next(id)) { /* etape suivante, dans la meme execution */ } }
// A l'heure dite : « sent » est pris avant l'envoi, deux executions ne publient pas deux fois.
async function deliver(p: Podcast): Promise<void> {
  if (p.sent || !p.publish_at || Date.parse(p.publish_at) > Date.now() || !await patchPodcast('id=eq.' + p.id + '&status=eq.ready&sent=is.null', { sent: [] })) return
  const token = Deno.env.get('BOT_TOKEN') || '', daily = p.kind !== 'special'; let nets = p.nets ?? (p.kind === 'special' ? 1 : (await podSettings()).slots[p.kind].nets)
  if (daily && nets & 1 && await off('general')) nets ^= 1   // /stop General
  if (daily) await markSent('podcast-' + p.kind)   // il est sur le site : le rapport du soir le compte
  if (nets & NETS) await patchPodcast('id=eq.' + p.id, { nets, clip: nets & NETS & ~TALL ? 'wait' : null, tall: nets & TALL ? 'wait' : null, tries: 0, claimed_at: null })
  const { sent, missed } = await share(p, nets, token)
  console.log('podcast', p.id, p.kind, 'envoye', sent.length, 'manque', missed.join(', ') || '-')
  if (sent.length) await patchPodcast('id=eq.' + p.id, { sent })
  if (missed.length) await dmOwner(token, '⚠️ Podcast non envoyé dans ' + missed.join(', ') + '. Il est bien sur le site.')
}
// Une video par execution, la carree d'abord, puis ses reseaux. Au bout de cinq essais (execution coupee, site injoignable), le texte et le lien partent seuls.
async function onAir(id: number): Promise<void> {
  const p = await getPodcast(id), shape = p?.clip === 'wait' ? 'clip' : 'tall', mine = 'id=eq.' + id + '&status=eq.ready&' + shape + '=eq.wait'
  if (p?.status !== 'ready' || p[shape] !== 'wait' || spoke || BORN + LIFE - Date.now() < 60000) return
  spoke = true
  if (!await patchPodcast(mine + '&tries=eq.' + p.tries, { claimed_at: new Date().toISOString(), tries: p.tries + 1 })) return
  const over = p.tries >= 5, tall = shape === 'tall', file = over ? '' : await clip(p, tall), token = Deno.env.get('BOT_TOKEN') || ''
  if (!file && !over) { await patchPodcast(mine, { claimed_at: null }); return }
  if (!await patchPodcast(mine, { [shape]: file || 'none', claimed_at: null, tries: 0 })) { if (file) await dropFiles([file]); return }   // retire entre-temps
  const missed = await onNets(p, p.nets || 0, file, !!(await loadAccount('buffer'))?.paid, tall)
  if (over && !tall) await dmOwner(token, '⚠️ Podcast : la vidéo pour les réseaux n’a pas pu être fabriquée. Ils reçoivent le texte et le lien.')
  if (missed.length) await dmOwner(token, '⚠️ Podcast non envoyé sur ' + missed.join(', ') + '. Il est bien sur le site.')
}
async function clip(p: Podcast, tall: boolean): Promise<string> {
  const from = Date.now(), bytes = await makeClip(p, tall).catch((e) => { console.error('podcast video', String(e).slice(0, 200)); return null }), file = bytes ? await keepFile(p.id, 'fr', 'mp4', bytes) : ''
  console.log('podcast', p.id, tall ? 'video verticale' : 'video', file || 'a refaire', Math.round((bytes?.length || 0) / 1024), 'Ko', Date.now() - from, 'ms')
  return file
}
async function next(id: number): Promise<boolean> {
  const p = await getPodcast(id); if (p?.status === 'ready') { await deliver(p); await onAir(id) }
  if (!p || !NEED[p.status]) return false
  if (BORN + LIFE - Date.now() < NEED[p.status]) return false   // execution deja entamee : la minute suivante en ouvre une neuve
  if (p.status.startsWith('voice')) { if (spoke) return false; spoke = true }
  const free = 'id=eq.' + id + '&status=eq.' + p.status + '&tries=eq.' + p.tries   // deux executions ne prennent pas la meme etape
  if (!await patchPodcast(free, { claimed_at: new Date().toISOString(), tries: p.tries + 1 })) return false
  const trace: string[] = []; let patch: Patch | null = null
  try { patch = await step(p, trace) } catch (e) { trace.push('exception ' + String(e).slice(0, 160)) }
  console.log('podcast', id, p.kind, p.status, '->', patch?.status || 'a reprendre', trace.join(' / '))
  const over = !patch?.status && p.tries + 1 >= TRIES
  const done = await patchPodcast('id=eq.' + id + '&status=eq.' + p.status, over ? { status: 'failed', note: trace.join(' / ').slice(0, 500) } : { ...patch, claimed_at: null })
  const token = Deno.env.get('BOT_TOKEN') || ''
  if (over) await dmOwner(token, '⚠️ Podcast non produit (' + (p.kind === 'special' ? p.subject.slice(0, 80) : POINTS[p.kind].fr) + ') : ' + (p.status === 'facts' ? 'la presse ne répond pas.' : p.status === 'write' ? (p.note ? 'des faits n’ont pas pu être confirmés.' : 'les modèles de Google sont saturés.') : p.status === 'translate' ? 'les modèles de Google sont saturés.' : 'les voix de Google sont saturées.'))
  else if (done?.status === 'review' && p.status !== 'review') await showScript(token, done)
  else if (done?.status === 'listen') await showSound(token, done)
  return !!patch?.status && !!done
}

Deno.serve(async (req: Request) => {
  const secret = Deno.env.get('CRON_SECRET')
  if (!secret || req.headers.get('x-cron-secret') !== secret) return new Response('forbidden', { status: 403 })
  const b = await req.json().catch(() => ({}))
  if (b.clean) {   // un jour de marge sur ce que montre le site ; la video d'un podcast du owner ne sert plus apres quelques jours
    const before = (hours: number) => encodeURIComponent(new Date(Date.now() - (hours + 24) * 3600000).toISOString())
    const old = [...await podcasts('kind=neq.special&created_at=lt.' + before(KEPT.news) + '&limit=60'), ...await podcasts('kind=eq.special&created_at=lt.' + before(KEPT.special) + '&limit=60')]
    if (old.length && await dropFiles(old.flatMap(filesOf))) await db('podcasts?id=in.(' + old.map((p) => p.id).join(',') + ')', { method: 'DELETE' })
    const shown = await podcasts('kind=eq.special&status=eq.ready&created_at=lt.' + before(KEPT.news) + '&or=(clip.like.*.mp4,tall.like.*.mp4)&limit=60')
    for (const p of shown) if (await dropFiles(films(p))) await patchPodcast('id=eq.' + p.id, { ...(p.clip ? { clip: 'none' } : {}), ...(p.tall ? { tall: 'none' } : {}) })
    return Response.json({ cleaned: old.length, films: shown.length })
  }
  if (b.facts) { const trace: string[] = []; return Response.json({ facts: await subjectFacts(String(b.facts), trace), trace }) }   // essai : les faits d'un sujet, sans rien ouvrir
  if (b.clip) {
    const p = await getPodcast(Number(b.clip)), shape = b.tall ? 'tall' : 'clip', file = p?.fr.audio ? await clip(p, !!b.tall) : ''
    if (file) await patchPodcast('id=eq.' + p!.id + '&' + shape + '=is.null', { [shape]: file })
    return Response.json({ url: fileUrl(file) })
  }
  if (b.post) { const p = await getPodcast(Number(b.post)); return Response.json(p?.fr.audio ? await trial(p, Deno.env.get('BOT_TOKEN') || '') : { error: 'podcast' }) }
  let id = Number(b.id) || 0
  if (b.kind in POINTS) {
    const kind = b.kind as Daily, slot = (await podSettings()).slots[kind]
    if (!slot.on) return new Response('stopped')
    const made = await podcasts('kind=eq.' + kind + '&status=neq.failed&order=id.desc&limit=1')
    if (!b.now && made[0] && parisDay(new Date(made[0].created_at)) === parisDay()) return Response.json({ id: made[0].id, already: true })   // un seul par jour
    id = (await addPodcast({ kind, target: slot.avg, publish_at: b.now ? new Date().toISOString() : atParis(POINTS[kind].at) }))?.id || 0
  }
  if (!id) return new Response('unknown', { status: 400 })
  ;(globalThis as any).EdgeRuntime?.waitUntil?.(run(id))
  return Response.json({ id }, { status: 202 })
})
