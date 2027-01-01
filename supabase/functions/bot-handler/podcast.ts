// ================================================================
//  podcast.ts — /podcast (owner) : un podcast sur le sujet de son choix, publie dans le fil du site.
//    admin_pending "podcast:<duree>" : le sujet est attendu ; "podtext:<id>" : le dialogue retouche.
//    pod:t:<duree> | pod:go:<id> enregistrer | pod:edit:<id> | pod:again:<id> reecrire | pod:voice:<id> redire | pod:put:<id> publier
//    pod:no:<id> annuler | pod:off:<id> retirer du site | pod:list | pod:daily:<on|off> les trois points du jour | pod:menu | pod:close
//  L'ecriture et les voix sont faites par la fonction « podcast », qui appelle showScript puis showSound.
// ================================================================
import { esc } from '../_shared/ai.ts'
import { off, setSwitches } from '../_shared/feeds.ts'
import { addPodcast, dropFiles, filesOf, fileUrl, getPodcast, LONGEST, patchPodcast, type Podcast, podcasts, POINTS, TARGETS, WORDS_MAX } from '../_shared/podcast.ts'
import { db, dmOwner, OWNER_ID, tg } from '../_shared/publish.ts'
import { parse, turnsOf, wordsOf } from '../podcast/script.ts'
import { pend } from './heavy.ts'

type Run = (fn: string, body: Record<string, unknown>) => void
const SITE = 'https://franclecoq.github.io/#podcast', NL = '\n'
export const isPodcast = (data: string) => /^pod:(t:\d+|(go|edit|again|voice|put|no|off):\d+|daily:(on|off)|list|menu|close)$/.test(data)
const time = (s: number) => Math.floor(s / 60) + ' min' + (s % 60 ? ' ' + String(s % 60).padStart(2, '0') : '')
const say = (token: string, text: string, rows: any[][] = []) => tg(token, 'sendMessage', { chat_id: OWNER_ID, text, parse_mode: 'HTML', disable_web_page_preview: true, ...(rows.length ? { reply_markup: { inline_keyboard: rows } } : {}) })
const edit = (token: string, id: number, text: string, rows: any[][] = []) => tg(token, 'editMessageText', { chat_id: OWNER_ID, message_id: id, text, parse_mode: 'HTML', disable_web_page_preview: true, reply_markup: { inline_keyboard: rows } })
const keys = (token: string, id: number, rows: any[][]) => tg(token, 'editMessageReplyMarkup', { chat_id: OWNER_ID, message_id: id, reply_markup: { inline_keyboard: rows } })

const menu = async (target: number) => ({
  text: '🎙️ <b>Nouveau podcast</b>\n\nDe quoi on parle ? Envoie-moi ton sujet. Une phrase suffit, et tu peux y ajouter des liens ou tes notes.\n\nJe t\'envoie le dialogue à relire, puis le son à écouter. Rien n\'est publié sans ton accord.\n\n⏱️ Durée visée : <b>' + time(target) + '</b>',
  rows: [TARGETS.map((t) => ({ text: (t === target ? '✅ ' : '') + time(t), callback_data: 'pod:t:' + t })),
    [await off('podcast') ? { text: '▶️ Relancer les points du jour', callback_data: 'pod:daily:on' } : { text: '⏸️ Arrêter les points du jour', callback_data: 'pod:daily:off' }],
    [{ text: '🗑️ Retirer un podcast du site', callback_data: 'pod:list' }], [{ text: '❌ Annuler', callback_data: 'pod:close' }]],
})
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

const raw = (p: Podcast) => ['TITRE: ' + p.fr.title, 'RESUME: ' + p.fr.summary, p.fr.script].join(NL)
export async function showScript(token: string, p: Podcast): Promise<void> {
  const words = wordsOf(p.fr.script || ''), text = turnsOf(p.fr.script || '').map((t) => (t.who === 'FRANCIS' ? '🐓 <b>Francis</b> : ' : '👩 <b>Pauline</b> : ') + esc(t.text)).join(NL + NL)
  await say(token, '🎙️ <b>' + esc(p.fr.title || '') + '</b>\n<i>' + esc(p.fr.summary || '') + '</i>\n\n' + text + '\n\n📏 ' + words + ' mots, environ ' + time(Math.round((words / 3.05 + 9) / 5) * 5) + (p.note ? '\n⚠️ À vérifier : ' + esc(p.note) : ''), [
    [{ text: '🎙️ Enregistrer les voix', callback_data: 'pod:go:' + p.id }], [{ text: '✏️ Retoucher le texte', callback_data: 'pod:edit:' + p.id }], [{ text: '🔁 Réécrire autrement', callback_data: 'pod:again:' + p.id }], [{ text: '❌ Annuler', callback_data: 'pod:no:' + p.id }]])
}
export async function showSound(token: string, p: Podcast): Promise<void> {
  const sound = (side: Podcast['fr'], flag: string, rows?: any[][]) => tg(token, 'sendAudio', { chat_id: OWNER_ID, audio: fileUrl(side.audio), title: side.title, performer: 'Le Coq Français', duration: side.seconds, parse_mode: 'HTML', caption: flag + ' <b>' + esc(side.title || '') + '</b>\n' + esc(side.summary || ''), ...(rows ? { reply_markup: { inline_keyboard: rows } } : {}) })
  if (p.fr.photo) await tg(token, 'sendPhoto', { chat_id: OWNER_ID, photo: fileUrl(p.fr.photo), caption: '🖼️ L\'image du podcast sur le site' })
  await sound(p.fr, '🇫🇷')
  await sound(p.en, '🇬🇧', [[{ text: '✅ Publier sur le site', callback_data: 'pod:put:' + p.id }], [{ text: '🔁 Redire les voix', callback_data: 'pod:voice:' + p.id }], [{ text: '✏️ Retoucher le texte', callback_data: 'pod:edit:' + p.id }], [{ text: '❌ Annuler', callback_data: 'pod:no:' + p.id }]])
}

async function retouched(token: string, action: string, id: number, text: string): Promise<void> {
  const s = parse(text), words = s ? wordsOf(s.script) : 0
  if (!s) { await dmOwner(token, '❌ Je ne retrouve pas le dialogue. Garde « TITRE: », « RESUME: », et « FRANCIS: » ou « PAULINE: » au début de chaque ligne, puis renvoie-moi le tout.'); return }
  if (words > WORDS_MAX) { await dmOwner(token, '❌ ' + words + ' mots : au-delà de ' + WORDS_MAX + ', l\'épisode dépasse ' + time(LONGEST) + '. Raccourcis et renvoie-le.'); return }
  const mine = await db('admin_pending?action=eq.' + action, { method: 'DELETE' }, 'return=representation')   // un message rejoue ne compte qu'une fois
  if (!mine || !(await mine.json()).length) return
  const old = await getPodcast(id), p = old && await patchPodcast('id=eq.' + id + '&status=in.(review,listen)', { fr: { ...(s.title === old.fr.title ? { photo: old.fr.photo } : {}), ...s }, en: s.title === old.fr.title ? { photo: old.en.photo } : {}, note: '', status: 'review' })
  if (p) await showScript(token, p); else await dmOwner(token, GONE)
}
const GONE = '⌛ Ce podcast n\'est plus en attente.'

export async function podcastButton(token: string, data: string, message: any, run: Run): Promise<void> {
  const [, what, arg] = data.split(':'), id = Number(arg), here = message.message_id
  if (what === 'close') { await db('admin_pending?owner_id=eq.' + OWNER_ID + '&action=like.podcast*', { method: 'DELETE' }); await edit(token, here, '❌ Annulé.'); return }
  if (what === 't' || what === 'menu' || what === 'daily') {
    if (what === 'daily') await setSwitches([{ feed: { key: 'podcast', name: '🎙️ Points du jour', what: '', on: ['site'] }, cut: arg === 'off' ? ['site'] : [] }])
    const target = what === 't' && TARGETS.includes(id) ? id : TARGETS[1]
    await pend('podcast:' + target)
    const m = await menu(target); await edit(token, here, m.text, m.rows); return
  }
  if (what === 'list') {
    const list = await podcasts('status=eq.ready&publish_at=gte.' + encodeURIComponent(new Date(Date.now() - 72 * 3600000).toISOString()) + '&order=publish_at.desc&limit=10')
    await edit(token, here, list.length ? '🗑️ <b>Lequel retirer du site ?</b>\n\nIl disparaît en une minute, dans les deux langues.' : '🗑️ Aucun podcast sur le site en ce moment.',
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
  if (what === 'put') {
    if (!await patchPodcast(from('listen'), { status: 'ready', publish_at: new Date().toISOString() })) { await say(token, GONE); return }
    await keys(token, here, [[{ text: '🌐 Voir sur le site', url: SITE }], [{ text: '🗑️ Retirer du site', callback_data: 'pod:off:' + id }]])
    await say(token, '✅ Podcast publié. Il apparaît dans le fil du site d\'ici une minute, en français et en anglais.'); return
  }
  // no : avant publication ; off : deja sur le site.
  const gone = await patchPodcast(what === 'off' ? from('ready') : from('facts', 'write', 'review', 'translate', 'photo', 'voice_fr', 'voice_en', 'listen'), { status: 'cancelled' })
  if (!gone) { await say(token, GONE); return }
  await dropFiles(filesOf(gone))
  if (what === 'off' && !/Lequel/.test(message.text || '')) { await keys(token, here, [[{ text: '🗑️ Retiré du site', callback_data: 'noop' }]]); return }
  if (what === 'off') { await podcastButton(token, 'pod:list', message, run); return }
  await keys(token, here, [[{ text: '❌ Annulé', callback_data: 'noop' }]])
}
