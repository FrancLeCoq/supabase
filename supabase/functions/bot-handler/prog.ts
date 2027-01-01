// ================================================================
//  « Publier plus tard » (/post et actus) et la liste des posts programmes, bouton de /post (owner).
//  Le brouillon (publish_drafts) reste tel quel jusqu'a la date ; il passe alors dans
//  scheduled_posts, jamais nettoyee le soir. Le texte est traduit et verifie des la
//  programmation : a l'heure dite, il n'y a plus qu'a envoyer.
//    admin_pending : "later:<brouillon>:<cases>:<message>" ou "when:<post>", en attente de la date.
// ================================================================
import { esc } from '../_shared/ai.ts'
import { db, dmOwner, OWNER_ID, sendPhoto, tg } from '../_shared/publish.ts'
import { isClip, isGif } from '../_shared/social.ts'
import { extras, homeOf, places, plain, type Row, titleOf } from './draft.ts'
import { pend } from './heavy.ts'
import { AI, aiRow, choiceKeyboard, hasAi, placesText, prepare, send, WHERE } from './post.ts'
import { parseWhen, showDate } from './when.ts'

interface Post { id: number; text: string; media: string; places: number; home: 'en' | 'fr'; en: string | null; fr: string | null; publish_at: string | null; claimed_at: string | null; error: string | null; news: { title: string; slot: string; text: string; photoEn?: string; signed?: boolean; html?: boolean; pin?: number } | null }   // news : actu, dont les deux langues sont deja pretes
const HOW = 'Exemples : <code>18h30</code>, <code>demain 9h</code>, <code>vendredi 20h</code>, <code>25/12 18h30</code>, <code>dans 2h</code> (heure de Paris).'

const rows = async (res: Response | null): Promise<Post[]> => res ? await res.json() : []
const get = async (id: number) => (await rows(await db('scheduled_posts?id=eq.' + id)))[0]
const patch = (filter: string, body: unknown) => db('scheduled_posts?' + filter, { method: 'PATCH', body: JSON.stringify(body) }, 'return=representation').then(rows)
const say = (token: string, text: string, inline_keyboard?: any[][]) => tg(token, 'sendMessage', { chat_id: OWNER_ID, text, parse_mode: 'HTML', disable_web_page_preview: true, ...(inline_keyboard ? { reply_markup: { inline_keyboard } } : {}) })
// Dans /post, avec leur nombre, et sous chaque post programme.
const ALL = [{ text: '🗓 Tous les posts programmés', callback_data: 'pl:list' }]
export async function listButton(): Promise<{ text: string; callback_data: string }[]> {
  const n = (await rows(await db('scheduled_posts?select=id&limit=100'))).length
  return [{ text: '🗓 Programmés' + (n ? ' (' + n + ')' : ''), callback_data: 'pl:list' }]
}
const gone = (token: string) => say(token, '⚠️ Ce post est déjà publié, en cours d\'envoi ou annulé.', [ALL])
// Un envoi commence sans resultat depuis 5 min a ete interrompu.
const sending = (p: Post) => !!p.claimed_at && !p.error && Date.now() - Date.parse(p.claimed_at) < 300000
const actions = ({ id, media, places }: Post) => [...(isClip(media) ? [aiRow(hasAi(places), 'pl:ai:' + id)] : []), [{ text: '🗓 Reprogrammer', callback_data: 'pl:when:' + id }], [{ text: '🎯 Changer où publier', callback_data: 'pl:where:' + id }], [{ text: '❌ Annuler ce post', callback_data: 'pl:del:' + id }]]
const icon = (p: Post) => !p.media ? '✍️' : isGif(p.media) ? '🎞️' : isClip(p.media) ? '🎬' : '🖼️'
const state = (p: Post) => sending(p) ? '⏳ envoi en cours'
  : p.claimed_at ? '⚠️ non parti (' + esc(p.error || 'envoi interrompu, vérifie tes réseaux avant de le relancer') + ')'
  : '🗓 ' + showDate(p.publish_at || 0)
const kind = (p: Post) => p.news ? ' · ' + esc(p.news.title) : ''
const claim = (p: Post) => 'id=eq.' + p.id + '&claimed_at=' + (p.claimed_at ? 'eq.' + encodeURIComponent(p.claimed_at) : 'is.null')   // rien ne change si l'envoi a demarre entre-temps
const cases = (p: Post, mask: number) => choiceKeyboard(p.id, mask, p.media, p.text, 'edit')

async function pickPlaces(token: string, p: Post): Promise<void> {
  await tg(token, 'sendMessage', { chat_id: OWNER_ID, text: WHERE(p.media, p.text), reply_markup: await cases(p, p.places) })
}
async function askWhen(token: string, id: number): Promise<void> {
  const ok = await pend('when:' + id)
  await say(token, ok ? '🗓 <b>Quand faut-il publier ?</b>\n\n' + HOW : '❌ Souci technique, réessaie dans un instant.')
}

// « Publier plus tard » : la question remplace les cases, sur place. Le brouillon peut encore partir tout de suite.
export async function askLater(token: string, d: Row, mask: number, message: any): Promise<void> {
  const ask = { chat_id: OWNER_ID, message_id: message.message_id, parse_mode: 'HTML', text: '🗓 <b>Quand faut-il publier ?</b>\n' + placesText(mask) + '\n\n' + HOW,
    reply_markup: { inline_keyboard: [[{ text: '🚀 Publier maintenant', callback_data: 'prgo:' + d.id + ':' + mask }], [{ text: '↩️ Changer où publier', callback_data: 'prback:' + d.id + ':' + mask }], [{ text: '❌ Annuler', callback_data: (d.fr ? 'pd:no:' : 'prno:') + d.id }]] } }
  if (!await pend('later:' + d.id + ':' + mask + ':' + message.message_id)) await dmOwner(token, '❌ Souci technique, réessaie dans un instant.')
  else await tg(token, 'editMessageText', ask)
}
// La date de ce brouillon. Illisible : elle reste attendue.
export async function setLater(token: string, action: string, input: string): Promise<void> {
  const { at, error } = parseWhen(input), [id, mask, messageId] = action.split(':').slice(1).map(Number), draft = 'publish_drafts?id=eq.' + id
  if (error) { await say(token, '❌ ' + error + '\n\n' + HOW); return }
  // Reservation : un message rejoue, ou « Publier maintenant » au meme instant, ne fait pas deux posts.
  const mine = await db(draft + '&claimed_at=is.null', { method: 'PATCH', body: JSON.stringify({ claimed_at: new Date().toISOString() }) }, 'return=representation'), d: Row | undefined = mine ? (await mine.json())[0] : undefined
  await db('admin_pending?action=eq.' + action, { method: 'DELETE' })
  if (!d) { await say(token, '⚠️ Déjà publié ou annulé. Relance la commande.'); return }
  const media = d.photo_file_id || '', news = d.fr ? { title: titleOf(d), slot: d.log_slot || '', text: d.log_text || '', ...extras(d) } : null
  let saved: Post | undefined, why = ''
  try {
    const r = news ? { home: homeOf(d), en: d.en, fr: d.fr, error: '' } : await prepare(d.en, media, mask)
    why = r.error
    if (!why) [saved] = await rows(await db('scheduled_posts', { method: 'POST', body: JSON.stringify({ text: news ? plain(d) : d.en, media, places: mask, home: r.home, en: r.en, fr: r.fr, news, publish_at: new Date(at).toISOString() }) }, 'return=representation'))
  } catch (e) { console.error('plus tard', String(e)) }
  if (!saved) {
    await db(draft, { method: 'PATCH', body: JSON.stringify({ claimed_at: null }) }); await pend(action)
    await say(token, '❌ ' + esc(why || 'Souci technique.') + ' Rien n\'a été programmé.' + (why ? '' : ' Renvoie-moi la date.'))
    return
  }
  await db(draft, { method: 'DELETE' })
  if (messageId) await tg(token, 'editMessageReplyMarkup', { chat_id: OWNER_ID, message_id: messageId, reply_markup: { inline_keyboard: [] } })
  await say(token, '✅ <b>Programmé : ' + showDate(at) + '</b>\n' + placesText(mask) + (news && news.slot !== 'post' ? '\n\n💡 Si l\'info change d\'ici là, annule-la ici.' : ''), [...actions(saved), ALL])
}

// Nouvelle date d'un post programme. Rend false si elle est a redonner.
export async function setWhen(token: string, id: number, input: string): Promise<boolean> {
  const { at, error } = parseWhen(input)
  if (error) { await say(token, '❌ ' + error + '\n\n' + HOW); return false }
  const p = await get(id)
  if (!p || sending(p) || !p.places || p.fr === null) { await gone(token); return true }
  const [done] = await patch(claim(p), { publish_at: new Date(at).toISOString(), claimed_at: null, error: null })
  if (!done) { await gone(token); return true }
  await say(token, '✅ <b>Programmé : ' + showDate(at) + '</b>\n' + placesText(p.places), [...actions(p), ALL])
  return true
}

async function postList(token: string): Promise<void> {
  const res = await db('scheduled_posts?order=publish_at.asc.nullslast,id&limit=26')
  if (!res) { await say(token, '❌ Liste indisponible, réessaie dans un instant.'); return }
  const all = await rows(res), list = all.slice(0, 25)
  if (!list.length) { await say(token, '🗓 Rien de programmé.\n\nPrépare un /post ou une actu, puis touche « 🗓 Publier plus tard ».'); return }
  const lines = list.map((p, i) => {
    const text = p.text.replace(/\s+/g, ' '), short = [...text].slice(0, 60).join('')
    return '<b>' + (i + 1) + '.</b> ' + state(p) + kind(p) + '\n' + icon(p) + (hasAi(p.places) && isClip(p.media) ? '🤖' : '') + ' ' + (text ? esc(short) + (short.length < text.length ? '…' : '') : '<i>sans texte</i>') + (p.places ? '\n<i>' + placesText(p.places) + '</i>' : '')
  })
  await say(token, '🗓 <b>Posts programmés</b>\n\n' + lines.join('\n\n') + (all.length > 25 ? '\n\n… et d\'autres ensuite.' : '') + '\n\n👁 voir · 🗓 reprogrammer · ❌ annuler',
    list.map((p, i) => [['👁', 'see'], ['🗓', 'when'], ['❌', 'del']].map(([t, a]) => ({ text: t + ' ' + (i + 1), callback_data: 'pl:' + a + ':' + p.id }))))
}

// Boutons : pp:<id>:<cases> (cocher) | ppgo:<id>:<cases> (enregistrer) | pl:list | pl:see|when|where|ai|del|yes|no:<id>
export const isProg = (data: string) => /^((pp(go)?|pl:(see|when|where|ai|del|yes|no)):\d+|pl:list$)/.test(data)
export async function progButton(token: string, data: string, message: any): Promise<void> {
  if (data === 'pl:list') return postList(token)
  const keyboard = (reply_markup: any) => tg(token, 'editMessageReplyMarkup', { chat_id: OWNER_ID, message_id: message.message_id, reply_markup })
  const parts = data.replace(/^pl:/, '').split(':'), action = parts[0], id = Number(parts[1]), mask = Number(parts[2]) || 0
  const p = await get(id)
  if (!p || (sending(p) && action !== 'see')) { await gone(token); return }

  // Rien ne change avant « Enregistrer ».
  if (action === 'pp') { await keyboard(await cases(p, mask)); return }
  if (action === 'ppgo') {
    await keyboard({ inline_keyboard: [] })
    const r = p.news ? null : await prepare(p.text, p.media, mask)
    if (r?.error || !(await patch(claim(p), { places: mask, ...(r ? { home: r.home, en: r.en, fr: r.fr } : {}) }))[0]) {
      await dmOwner(token, '❌ ' + (r?.error || 'Souci technique, réessaie.') + ' Rien n\'a changé.')
      await keyboard(await cases(p, mask))
    } else await say(token, '💾 <b>C\'est noté.</b>\n' + state(p) + '\n' + placesText(mask), actions({ ...p, places: mask }))
    return
  }
  if (action === 'ai') {
    const [now] = await patch(claim(p), { places: p.places ^ AI })
    if (now) await keyboard({ inline_keyboard: actions(now) }); else await gone(token)
    return
  }
  if (action === 'where') { await pickPlaces(token, p); return }
  if (action === 'when') { await askWhen(token, id); return }
  if (action === 'see') {
    if (p.media) await sendPhoto(token, OWNER_ID, { url: p.media }, '')
    await say(token, state(p) + kind(p) + (p.places ? '\n<i>' + placesText(p.places) + '</i>' : '') + '\n\n' + (p.text ? esc(p.text.slice(0, 3500)) + (p.text.length > 3500 ? '…' : '') : '<i>sans texte</i>'), sending(p) ? undefined : actions(p))
    return
  }
  if (action === 'no') { await keyboard({ inline_keyboard: [] }); await say(token, '👍 Post gardé.'); return }
  if (action === 'del') {
    await say(token, '❓ Annuler ce post ? Il sera effacé définitivement.\n\n' + icon(p) + ' ' + (p.text ? esc(p.text.slice(0, 200)) : '<i>sans texte</i>') + '\n' + state(p),
      [[{ text: '🗑 Oui, l\'annuler', callback_data: 'pl:yes:' + id }], [{ text: '↩️ Non, le garder', callback_data: 'pl:no:' + id }]])
    return
  }
  const del = await db('scheduled_posts?' + claim(p), { method: 'DELETE' }, 'return=representation')
  if (!(await rows(del)).length) { await gone(token); return }
  await keyboard({ inline_keyboard: [] })
  await say(token, '❌ Post annulé.')
}

// A l'heure dite (fonction post-prog). La reservation empeche un double envoi.
export async function publishScheduled(token: string, id: number): Promise<void> {
  let [p] = await patch('id=eq.' + id + '&claimed_at=is.null&publish_at=lte.' + new Date().toISOString(), { claimed_at: new Date().toISOString(), error: null })
  if (!p) return
  let error = ''
  // La traduction du bouton Telegram manquait a la programmation : dernier essai.
  if (p.text && !p.news && !(p.en && p.fr)) {
    const r = await prepare(p.text, p.media, p.places).catch(() => null)
    if (r?.en && r.fr) p = { ...p, home: r.home, en: r.en, fr: r.fr }
  }
  try { error = await send(token, { home: p.home, en: p.en || '', fr: p.fr || '', ...(p.news ? { net: p.fr || '', photoEn: p.news.photoEn, signed: p.news.signed, html: p.news.html, pin: p.news.pin, log: { slot: p.news.slot, text: p.news.text } } : {}) }, p.media, p.places, p.news ? p.news.title + ' (envoi programmé)' : 'Post programmé') }
  catch (e) { console.error('post-prog', id, String(e)); error = 'envoi interrompu, vérifie tes réseaux avant de le relancer' }
  if (!error) { await db('scheduled_posts?id=eq.' + id, { method: 'DELETE' }); return }
  await patch('id=eq.' + id, { error })
  await say(token, '⚠️ Ton post programmé n\'est pas parti : ' + esc(error) + '\n\nIl est gardé, tu peux le reprogrammer.', actions(p))
}
