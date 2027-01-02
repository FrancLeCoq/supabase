// ================================================================
//  podcast.ts — /podcast (owner) : un podcast sur le sujet de son choix, publie dans le fil du site.
//    admin_pending "podcast:<duree>" : le sujet est attendu ; "podtext:<id>" : le dialogue retouche.
//    pod:t:<duree> | pod:go:<id> enregistrer | pod:edit:<id> | pod:again:<id> reecrire | pod:voice:<id> redire
//    pod:ch:<id>:<canaux> cocher ou decocher | pod:pub:<id>:<canaux> publier sur le site et dans ces canaux | pod:no:<id> annuler | pod:off:<id> retirer du site et de Telegram | pod:list | pod:menu | pod:close
//    pod:auto : les trois points du jour, matin, mi-journee, soiree ; pod:duo:<rang> la voix de Pauline
//    pod:s:<rang> : les reglages d'un point. pod:on:<rang> le coupe ou le relance | pod:avg|max:<rang>:<up|down> ses durees | pod:net:<rang>:<bit> un de ses canaux
//  L'ecriture et les voix sont faites par la fonction « podcast », qui appelle showScript puis showSound.
// ================================================================
import { esc } from '../_shared/ai.ts'
import { addPodcast, DAILY, dropFiles, EVERYWHERE, filesOf, fileUrl, getPodcast, longer, longestOf, NETS, onSite, patchPodcast, PLACES, type Podcast, podcasts, podSettings, POINTS, saveDuo, saveSlot, type Settings, TARGETS, WOMEN, wordsMost } from '../_shared/podcast.ts'
import { db, dmOwner, OWNER_ID, tg } from '../_shared/publish.ts'
import { head, parse, turnsOf, wordsOf } from '../podcast/script.ts'
import { unshare } from '../podcast/share.ts'
import { pend } from './heavy.ts'

type Run = (fn: string, body: Record<string, unknown>) => void
const SITE = 'https://franclecoq.github.io/#podcast', NL = '\n'
export const isPodcast = (data: string) => /^pod:(t:\d+|(go|edit|again|voice|no|off|s|on|duo):\d+|(ch|pub|net):\d+:\d+|(avg|max):\d:(up|down)|auto|list|menu|close)$/.test(data)
const time = (s: number) => Math.floor(s / 60) + ' min' + (s % 60 ? ' ' + String(s % 60).padStart(2, '0') : '')
const clock = (s: number) => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0')   // court : un bouton etroit coupe son texte
const say = (token: string, text: string, rows: any[][] = []) => tg(token, 'sendMessage', { chat_id: OWNER_ID, text, parse_mode: 'HTML', disable_web_page_preview: true, ...(rows.length ? { reply_markup: { inline_keyboard: rows } } : {}) })
const edit = (token: string, id: number, text: string, rows: any[][] = []) => tg(token, 'editMessageText', { chat_id: OWNER_ID, message_id: id, text, parse_mode: 'HTML', disable_web_page_preview: true, reply_markup: { inline_keyboard: rows } })
const keys = (token: string, id: number, rows: any[][]) => tg(token, 'editMessageReplyMarkup', { chat_id: OWNER_ID, message_id: id, reply_markup: { inline_keyboard: rows } })

const NAMES = { morning: '🌅 Matin', midday: '☀️ Mi-journée', evening: '🌙 Soirée' }, on = (mask: number, bit: number) => !!(mask & bit), at = (k: typeof DAILY[number]) => POINTS[k].at.replace(':', 'h')
const active = (set: Settings) => DAILY.filter((k) => set.slots[k].on).map((k) => NAMES[k].slice(NAMES[k].indexOf(' ') + 1).toLowerCase()).join(', ') || 'aucun'
const channels = (nets: number) => PLACES.filter((x) => on(nets, x.bit)).map((x) => x.name).join(', ')
const check = (yes: boolean, text: string, data: string) => ({ text: (yes ? '✅ ' : '⬜ ') + text, callback_data: data })
// Les canaux, deux par ligne.
const boxes = (nets: number, data: (bit: number) => string) => PLACES.flatMap((_, i) => i % 2 ? [] : [PLACES.slice(i, i + 2).map((x) => check(on(nets, x.bit), x.name, data(x.bit)))])
const menu = async (target: number) => { const set = await podSettings(); return {
  text: '🎙️ <b>Nouveau podcast</b>\n\nDe quoi on parle ? Envoie-moi ton sujet, l\'angle et tes questions. Une phrase suffit, et tu peux y ajouter des liens ou tes notes.\n\nJe t\'envoie le dialogue à relire, puis le son à écouter. Rien n\'est publié sans ton accord.\n\n⏱️ Durée visée : <b>' + time(target) + '</b>',
  rows: [TARGETS.map((t) => ({ text: (t === target ? '✅ ' : '') + time(t), callback_data: 'pod:t:' + t })),
    [{ text: '⚙️ Auto : ' + active(set), callback_data: 'pod:auto' }],
    [{ text: '🗑️ Retirer un podcast', callback_data: 'pod:list' }], [{ text: '❌ Annuler', callback_data: 'pod:close' }]],
} }
// Les trois points du jour, puis les reglages de chacun : sa duree, ses canaux.
function auto(set: Settings) {
  return {
    text: '⚙️ <b>Podcasts automatiques</b>\n\nChoisis le point à régler :\n\n' + DAILY.map((k) => { const s = set.slots[k]; return '<b>' + NAMES[k] + ', ' + at(k) + '</b>\n' + (s.on ? '⏱️ ' + time(s.avg) + ', ' + time(s.max) + ' au plus\n📣 🌐 Site' + (channels(s.nets) ? ', ' + channels(s.nets) : '') : '⏸️ Arrêté') }).join(NL + NL) + '\n\n🎙️ Voix : <b>Achird et ' + WOMEN[set.duo] + '</b>',
    rows: [...DAILY.map((k, i) => [{ text: (set.slots[k].on ? '' : '⏸️ ') + NAMES[k] + ' · ' + at(k), callback_data: 'pod:s:' + i }]),
      [{ text: '👩 Voix de Pauline : ' + WOMEN[set.duo] + ' 🔁', callback_data: 'pod:duo:' + (set.duo + 1) % WOMEN.length }], [{ text: '↩️ Retour', callback_data: 'pod:menu' }]],
  }
}
function slot(set: Settings, i: number) {
  const k = DAILY[i], s = set.slots[k], line = (d: 'avg' | 'max', text: string) => [{ text: '➖', callback_data: 'pod:' + d + ':' + i + ':down' }, { text: text + ' ' + clock(s[d]), callback_data: 'noop' }, { text: '➕', callback_data: 'pod:' + d + ':' + i + ':up' }]
  return {
    text: '⚙️ <b>' + NAMES[k] + ', ' + at(k) + '</b>\n\n' + (s.on ? '✅ Actif, préparé 45 min avant' : '⏸️ Arrêté') + '\n⏱️ Durée : <b>' + time(s.avg) + '</b> en moyenne, <b>' + time(s.max) + '</b> au plus\n📣 Envoi : <b>🌐 site' + (channels(s.nets) ? ', ' + channels(s.nets) : '') + '</b>\n\nUn changement de durée vaut dès le prochain épisode préparé, un canal dès le prochain envoi.\n\nTelegram reçoit les deux lecteurs, 🇫🇷 et 🇬🇧. Les réseaux reçoivent une vidéo en français, verticale pour Instagram et TikTok.',
    rows: [[check(!!s.on, s.on ? 'Actif' : 'Arrêté', 'pod:on:' + i)], line('avg', 'Moy.'), line('max', 'Max'), ...boxes(s.nets, (bit) => 'pod:net:' + i + ':' + bit), [{ text: '↩️ Retour', callback_data: 'pod:auto' }]],
  }
}
// « /podcast » seul demande le sujet ; « /podcast la saison de F1 » part tout de suite.
export async function podcast(token: string, subject: string, run: Run): Promise<void> {
  if (subject) { await ordered(token, 'podcast:' + TARGETS[1], subject, run); return }
  await pend('podcast:' + TARGETS[1])
  const m = await menu(TARGETS[1]); await say(token, m.text, m.rows)
}
// Le sujet, ou le dialogue retouche.
export async function ordered(token: string, action: string, text: string, run: Run): Promise<void> {
  const [kind, n] = action.split(':')
  if (kind === 'podtext') { await retouched(token, action, Number(n), text); return }
  await db('admin_pending?owner_id=eq.' + OWNER_ID, { method: 'DELETE' })
  const p = await addPodcast({ kind: 'special', subject: text.slice(0, 6000), target: TARGETS.includes(Number(n)) ? Number(n) : TARGETS[1] })
  if (!p) { await dmOwner(token, '❌ Souci technique, réessaie dans un instant.'); return }
  await say(token, '🎙️ ⏳ Je cherche les faits et j\'écris le dialogue. Compte quelques minutes, parfois plus quand les modèles de Google sont saturés.', [[{ text: '❌ Annuler', callback_data: 'pod:no:' + p.id }]])
  run('podcast', { id: p.id })
}

const raw = (p: Podcast) => head(p.fr)
export async function showScript(token: string, p: Podcast): Promise<void> {
  const words = wordsOf(p.fr.script || ''), text = turnsOf(p.fr.script || '').map((t) => (t.who === 'FRANCIS' ? '🐓 <b>Francis</b> : ' : '👩 <b>Pauline</b> : ') + esc(t.text)).join(NL + NL)
  await say(token, '🎙️ <b>' + esc(p.fr.title || '') + '</b>\n<i>' + esc(p.fr.summary || '') + '</i>\n\n' + text + '\n\n📏 ' + words + ' mots, environ ' + time(Math.round((words / 3 + 7) / 5) * 5) + (p.note ? '\n⚠️ À vérifier : ' + esc(p.note) : ''), [
    [{ text: '🎙️ Enregistrer les voix', callback_data: 'pod:go:' + p.id }], [{ text: '✏️ Retoucher le texte', callback_data: 'pod:edit:' + p.id }], [{ text: '🔁 Réécrire autrement', callback_data: 'pod:again:' + p.id }], [{ text: '❌ Annuler', callback_data: 'pod:no:' + p.id }]])
}
// Pret a publier. nets : canaux coches ; chaque case porte le choix entier, rien n'est garde avant « Publier ».
const ready = (id: number, nets: number) => { const n = PLACES.filter((x) => on(nets, x.bit)).length; return [
  ...boxes(nets, (bit) => 'pod:ch:' + id + ':' + (nets ^ bit)), [{ text: '📣 Publier : 🌐 site ' + (n ? '+ ' + n + (n > 1 ? ' canaux' : ' canal') : 'seulement'), callback_data: 'pod:pub:' + id + ':' + nets }],
  [{ text: '🔁 Redire les voix', callback_data: 'pod:voice:' + id }], [{ text: '✏️ Retoucher le texte', callback_data: 'pod:edit:' + id }], [{ text: '❌ Annuler', callback_data: 'pod:no:' + id }]] }
export async function showSound(token: string, p: Podcast): Promise<void> {
  const sound = (side: Podcast['fr'], flag: string, rows?: any[][]) => tg(token, 'sendAudio', { chat_id: OWNER_ID, audio: fileUrl(side.audio), title: side.title, performer: 'Le Coq Français', duration: side.seconds, parse_mode: 'HTML', caption: flag + ' <b>' + esc(side.title || '') + '</b>\n' + esc(side.summary || ''), ...(rows ? { reply_markup: { inline_keyboard: rows } } : {}) })
  if (p.fr.photo) await tg(token, 'sendPhoto', { chat_id: OWNER_ID, photo: fileUrl(p.fr.photo), caption: '🖼️ L\'image du podcast sur le site' })
  await sound(p.fr, '🇫🇷')
  await sound(p.en, '🇬🇧', ready(p.id, 1))
}

async function retouched(token: string, action: string, id: number, text: string): Promise<void> {
  const s = parse(text), words = s ? wordsOf(s.script) : 0, old = await getPodcast(id), longest = old ? longestOf(old, await podSettings()) : 120, most = wordsMost(longest)
  if (!s) { await dmOwner(token, '❌ Je ne retrouve pas le dialogue. Garde « TITRE: », « RESUME: », « SUJETS: », et « FRANCIS: » ou « PAULINE: » au début de chaque ligne, puis renvoie-moi le tout.'); return }
  if (words > most) { await dmOwner(token, '❌ ' + words + ' mots : au-delà de ' + most + ', l\'épisode dépasse ' + time(longest) + '. Raccourcis et renvoie-le.'); return }
  const mine = await db('admin_pending?action=eq.' + action, { method: 'DELETE' }, 'return=representation')   // un message rejoue ne compte qu'une fois
  if (!mine || !(await mine.json()).length) return
  const p = old && await patchPodcast('id=eq.' + id + '&status=in.(review,listen)', { fr: { ...(s.title === old.fr.title ? { photo: old.fr.photo } : {}), ...s }, en: s.title === old.fr.title ? { photo: old.en.photo } : {}, note: '', status: 'review' })
  if (p) await showScript(token, p); else await dmOwner(token, GONE)
}
const GONE = '⌛ Ce podcast n\'est plus en attente.'

export async function podcastButton(token: string, data: string, message: any, run: Run): Promise<void> {
  const [, what, arg, mask] = data.split(':'), id = Number(arg), nets = Number(mask) & EVERYWHERE, here = message.message_id
  if (what === 'close') { await db('admin_pending?owner_id=eq.' + OWNER_ID + '&action=like.podcast*', { method: 'DELETE' }); await edit(token, here, '❌ Annulé.'); return }
  if (/^(auto|s|on|net|duo|avg|max)$/.test(what)) {
    const set = await podSettings(), kind = DAILY[id], more = data.split(':')[3]
    if (what === 'duo') await saveDuo(id)
    else if (kind && what === 'on') await saveSlot(kind, 'on', set.slots[kind].on ? 0 : 1)
    else if (kind && what === 'net' && PLACES.some((x) => x.bit === Number(mask))) await saveSlot(kind, 'nets', set.slots[kind].nets ^ Number(mask))
    else if (kind && (what === 'avg' || what === 'max')) await longer(set, kind, what, more === 'up')
    await db('admin_pending?owner_id=eq.' + OWNER_ID + '&action=like.podcast*', { method: 'DELETE' })   // un message envoye d'ici n'est pas un sujet
    const now = await podSettings(), m = what === 'auto' || what === 'duo' || !kind ? auto(now) : slot(now, id); await edit(token, here, m.text, m.rows); return
  }
  if (what === 't' || what === 'menu') {
    const target = what === 't' && TARGETS.includes(id) ? id : TARGETS[1]
    await pend('podcast:' + target)
    const m = await menu(target); await edit(token, here, m.text, m.rows); return
  }
  if (what === 'list') {
    const list = await podcasts(onSite() + '&order=publish_at.desc&limit=20')
    await edit(token, here, list.length ? '🗑️ <b>Lequel retirer ?</b>\n\nIl disparaît du site en une minute, dans les deux langues, et de Telegram s\'il y a été envoyé.' : '🗑️ Aucun podcast sur le site en ce moment.',
      [...list.map((p) => [{ text: '🗑️ ' + (p.kind === 'special' ? '' : POINTS[p.kind].fr + ' : ') + (p.fr.title || '').slice(0, 48), callback_data: 'pod:off:' + p.id }]), [{ text: '↩️ Retour', callback_data: 'pod:menu' }]]); return
  }
  const old = await getPodcast(id), from = (...status: string[]) => 'id=eq.' + id + '&status=in.(' + status.join(',') + ')'
  if (!old) { await say(token, GONE); return }
  if (what === 'edit') {
    if (!/^(review|listen)$/.test(old.status)) { await say(token, GONE); return }
    await pend('podtext:' + id)
    await say(token, '✏️ <b>Retoucher le dialogue</b>\n\nTouche le texte pour le copier, corrige-le et renvoie-le-moi en entier. L\'anglais suivra.\n\n<code>' + esc(raw(old)) + '</code>'); return
  }
  const wait = (text: string) => keys(token, here, [[{ text, callback_data: 'noop' }], [{ text: '❌ Annuler', callback_data: 'pod:no:' + id }]])
  if (what === 'go') { if (!await patchPodcast(from('review'), { status: 'translate', claimed_at: null, tries: 0, note: '' })) { await say(token, GONE); return } await wait('⏳ J\'enregistre, trois à cinq minutes…'); run('podcast', { id }); return }
  if (what === 'again') { if (!await patchPodcast(from('review'), { status: 'write', fr: {}, en: {}, claimed_at: null, tries: 0, note: '' })) { await say(token, GONE); return } await wait('⏳ Je réécris…'); run('podcast', { id }); return }
  if (what === 'voice') { if (!await patchPodcast(from('listen'), { status: 'voice_fr', claimed_at: null, tries: 0 })) { await say(token, GONE); return } await wait('⏳ Je redis les voix…'); run('podcast', { id }); return }
  if (what === 'ch') { if (old.status === 'listen') await keys(token, here, ready(id, nets)); else await say(token, GONE); return }
  if (what === 'pub') {
    const places = channels(nets & ~NETS), far = channels(nets & NETS)
    if (!await patchPodcast(from('listen'), { status: 'ready', publish_at: new Date().toISOString(), nets, ...(nets ? {} : { sent: [] }) })) { await say(token, GONE); return }
    await keys(token, here, [[{ text: '🌐 Voir sur le site', url: SITE }], [{ text: '🗑️ Retirer', callback_data: 'pod:off:' + id }]])
    if (nets) run('podcast', { id })
    await say(token, '✅ Podcast publié. Il apparaît dans le fil du site d\'ici une minute, en français et en anglais' + (places ? ', et il part dans ' + places : '') + '.' + (far ? '\n\n🎬 Je fabrique sa vidéo, en français. Elle sort sur ' + far + ' d\'ici un quart d\'heure.' : '')); return
  }
  // no : avant publication ; off : deja sur le site.
  const gone = await patchPodcast(what === 'off' ? from('ready') : from('facts', 'write', 'review', 'translate', 'photo', 'voice_fr', 'voice_en', 'listen'), { status: 'cancelled' })
  if (!gone) { await say(token, GONE); return }
  await Promise.all([dropFiles(filesOf(gone)), unshare(gone, token)])
  if (what === 'off' && [gone.clip, gone.tall].some((f) => f && f !== 'wait') && gone.nets) await say(token, '🎬 Sa vidéo est peut-être déjà sur ' + channels(gone.nets & NETS) + '. /delete la retire là aussi, ou te donne son lien.')
  if (what === 'off' && !/Lequel/.test(message.text || '')) { await keys(token, here, [[{ text: '🗑️ Retiré', callback_data: 'noop' }]]); return }
  if (what === 'off') { await podcastButton(token, 'pod:list', message, run); return }
  await keys(token, here, [[{ text: '❌ Annulé', callback_data: 'noop' }]])
}
