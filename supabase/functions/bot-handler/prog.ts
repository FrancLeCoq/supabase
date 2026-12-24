// ================================================================
//  /postprog et /postlist (owner) — posts prepares a l'avance.
//  Table scheduled_posts, jamais nettoyee le soir. Le texte est traduit et
//  verifie des la programmation : a l'heure dite, il n'y a plus qu'a envoyer.
// ================================================================
import { esc } from '../_shared/ai.ts'
import { db, dmOwner, OWNER_ID, sendPhoto, tg } from '../_shared/publish.ts'
import { isClip, isGif } from '../_shared/social.ts'
import { choiceKeyboard, placesText, prepare, send, tooLong, WHERE } from './post.ts'
import { parseWhen, showDate } from './when.ts'

interface Post { id: number; text: string; media: string; places: number; home: 'en' | 'fr'; en: string | null; fr: string | null; publish_at: string | null; claimed_at: string | null; error: string | null }
const HOW = 'Exemples : <code>18h30</code>, <code>demain 9h</code>, <code>vendredi 20h</code>, <code>25/12 18h30</code>, <code>dans 2h</code> (heure de Paris).'

const rows = async (res: Response | null): Promise<Post[]> => res ? await res.json() : []
const get = async (id: number) => (await rows(await db('scheduled_posts?id=eq.' + id)))[0]
const patch = (filter: string, body: unknown) => db('scheduled_posts?' + filter, { method: 'PATCH', body: JSON.stringify(body) }, 'return=representation').then(rows)
const say = (token: string, text: string, inline_keyboard?: any[][]) => tg(token, 'sendMessage', { chat_id: OWNER_ID, text, parse_mode: 'HTML', disable_web_page_preview: true, ...(inline_keyboard ? { reply_markup: { inline_keyboard } } : {}) })
const gone = (token: string) => say(token, '⚠️ Ce post est déjà publié, en cours d\'envoi ou annulé. /postlist montre ce qui reste.')
// Un envoi commence sans resultat depuis 5 min a ete interrompu.
const sending = (p: Post) => !!p.claimed_at && !p.error && Date.now() - Date.parse(p.claimed_at) < 300000
const actions = (id: number) => [[{ text: '🗓 Reprogrammer', callback_data: 'pl:when:' + id }], [{ text: '🎯 Changer où publier', callback_data: 'pl:where:' + id }], [{ text: '❌ Annuler ce post', callback_data: 'pl:del:' + id }]]
const icon = (p: Post) => !p.media ? '✍️' : isGif(p.media) ? '🎞️' : isClip(p.media) ? '🎬' : '🖼️'
const state = (p: Post) => sending(p) ? '⏳ envoi en cours'
  : p.claimed_at ? '⚠️ non parti (' + esc(p.error || 'envoi interrompu, vérifie tes réseaux avant de le relancer') + ')'
  : p.publish_at ? '🗓 ' + showDate(p.publish_at) : '📝 à terminer'

const mode = (p: Post) => p.publish_at ? 'edit' as const : 'date' as const
async function pickPlaces(token: string, p: Post): Promise<void> {
  await tg(token, 'sendMessage', { chat_id: OWNER_ID, text: WHERE(p.media, p.text), reply_markup: await choiceKeyboard(p.id, p.places, p.media, p.text, mode(p)) })
}
async function askWhen(token: string, id: number): Promise<void> {
  const ok = await db('admin_pending?on_conflict=owner_id', { method: 'POST', body: JSON.stringify({ owner_id: String(OWNER_ID), action: 'when:' + id, created_at: new Date().toISOString() }) }, 'resolution=merge-duplicates,return=minimal')
  await say(token, ok ? '🗓 <b>Quand faut-il publier ?</b>\n\n' + HOW : '❌ Souci technique, réessaie avec /postlist.')
}

// Etape 1 : le contenu est enregistre, puis les cases.
export async function askProg(token: string, text: string, media: string): Promise<void> {
  const long = await tooLong(text)
  if (long) { await dmOwner(token, '❌ ' + long); return }
  const [p] = await rows(await db('scheduled_posts', { method: 'POST', body: JSON.stringify({ text, media }) }, 'return=representation'))
  if (p) await pickPlaces(token, p)
  else await dmOwner(token, '❌ Post non enregistré, réessaie.')
}

// Etape 3 : la date. Sert aussi a reprogrammer. Rend false si elle est a redonner.
export async function setWhen(token: string, id: number, input: string): Promise<boolean> {
  const { at, error } = parseWhen(input)
  if (error) { await say(token, '❌ ' + error + '\n\n' + HOW); return false }
  const p = await get(id)
  if (!p || sending(p) || !p.places || p.fr === null) { await gone(token); return true }
  // Rien n'est change si l'envoi a demarre entre-temps.
  const [done] = await patch('id=eq.' + id + '&claimed_at=' + (p.claimed_at ? 'eq.' + encodeURIComponent(p.claimed_at) : 'is.null'), { publish_at: new Date(at).toISOString(), claimed_at: null, error: null })
  if (!done) { await gone(token); return true }
  await say(token, '✅ <b>Programmé : ' + showDate(at) + '</b>\n' + placesText(p.places) + '\n\nTout est dans /postlist.', actions(id))
  return true
}

export async function postList(token: string): Promise<void> {
  const res = await db('scheduled_posts?order=publish_at.asc.nullslast,id&limit=26')
  if (!res) { await say(token, '❌ Liste indisponible, réessaie dans un instant.'); return }
  const all = await rows(res), list = all.slice(0, 25)
  if (!list.length) { await say(token, '🗓 Aucun post programmé.\n\n/postprog pour en préparer un.'); return }
  const lines = list.map((p, i) => {
    const text = p.text.replace(/\s+/g, ' '), short = [...text].slice(0, 60).join('')
    return '<b>' + (i + 1) + '.</b> ' + state(p) + '\n' + icon(p) + ' ' + (text ? esc(short) + (short.length < text.length ? '…' : '') : '<i>sans texte</i>') + (p.places ? '\n<i>' + placesText(p.places) + '</i>' : '')
  })
  await say(token, '🗓 <b>Posts programmés</b>\n\n' + lines.join('\n\n') + (all.length > 25 ? '\n\n… et d\'autres ensuite.' : '') + '\n\n👁 voir · 🗓 reprogrammer · ❌ annuler',
    list.map((p, i) => [['👁', 'see'], ['🗓', 'when'], ['❌', 'del']].map(([t, a]) => ({ text: t + ' ' + (i + 1), callback_data: 'pl:' + a + ':' + p.id }))))
}

// Boutons : pp:<id>:<cases> (cocher) | ppgo:<id>:<cases> (date) | ppno:<id> | pl:see|when|where|del|yes|no:<id>
export const isProg = (data: string) => /^(pp(go|no)?|pl:(see|when|where|del|yes|no)):\d+/.test(data)
export async function progButton(token: string, data: string, message: any): Promise<void> {
  const keyboard = (reply_markup: any) => tg(token, 'editMessageReplyMarkup', { chat_id: OWNER_ID, message_id: message.message_id, reply_markup })
  const parts = data.replace(/^pl:/, '').split(':'), action = parts[0], id = Number(parts[1]), mask = Number(parts[2]) || 0
  const p = await get(id)
  if (!p || (sending(p) && action !== 'see')) { await gone(token); return }

  if (action === 'pp' || action === 'ppgo' || action === 'ppno') {
    // Post deja programme : rien ne change avant « Enregistrer ».
    if (action === 'pp') { if (!p.publish_at) await patch('id=eq.' + id, { places: mask }); await keyboard(await choiceKeyboard(id, mask, p.media, p.text, mode(p))); return }
    if (action === 'ppgo') {
      await keyboard({ inline_keyboard: [] })
      const r = await prepare(p.text, p.media, mask)
      if (r.error || !(await patch('id=eq.' + id + '&claimed_at=' + (p.claimed_at ? 'eq.' + encodeURIComponent(p.claimed_at) : 'is.null'), { places: mask, home: r.home, en: r.en, fr: r.fr }))[0]) {
        await dmOwner(token, '❌ ' + (r.error || 'Souci technique, réessaie.') + (p.publish_at ? ' Rien n\'a changé.' : ' Rien n\'a été programmé.'))
        await keyboard(await choiceKeyboard(id, mask, p.media, p.text, mode(p)))
      } else if (p.publish_at) await say(token, '💾 <b>C\'est noté.</b>\n' + state(p) + '\n' + placesText(mask), actions(id))
      else await askWhen(token, id)
      return
    }
  }
  if (action === 'where') { await pickPlaces(token, p); return }
  if (action === 'when') { p.places && p.fr !== null ? await askWhen(token, id) : await pickPlaces(token, p); return }
  if (action === 'see') {
    if (p.media) await sendPhoto(token, OWNER_ID, { url: p.media }, '')
    await say(token, state(p) + (p.places ? '\n<i>' + placesText(p.places) + '</i>' : '') + '\n\n' + (p.text ? esc(p.text.slice(0, 3500)) + (p.text.length > 3500 ? '…' : '') : '<i>sans texte</i>'), sending(p) ? undefined : actions(id))
    return
  }
  if (action === 'no') { await keyboard({ inline_keyboard: [] }); await say(token, '👍 Post gardé.'); return }
  if (action === 'del' || (action === 'ppno' && p.publish_at)) {
    await say(token, '❓ Annuler ce post ? Il sera effacé définitivement.\n\n' + icon(p) + ' ' + (p.text ? esc(p.text.slice(0, 200)) : '<i>sans texte</i>') + '\n' + state(p),
      [[{ text: '🗑 Oui, l\'annuler', callback_data: 'pl:yes:' + id }], [{ text: '↩️ Non, le garder', callback_data: 'pl:no:' + id }]])
    return
  }
  // yes, ppno : seulement si l'envoi n'a pas demarre entre-temps.
  const del = await db('scheduled_posts?id=eq.' + id + '&claimed_at=' + (p.claimed_at ? 'eq.' + encodeURIComponent(p.claimed_at) : 'is.null'), { method: 'DELETE' }, 'return=representation')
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
  if (p.text && !(p.en && p.fr)) {
    const r = await prepare(p.text, p.media, p.places).catch(() => null)
    if (r?.en && r.fr) p = { ...p, home: r.home, en: r.en, fr: r.fr }
  }
  try { error = await send(token, { home: p.home, en: p.en || '', fr: p.fr || '' }, p.media, p.places, 'Post programmé') }
  catch (e) { console.error('post-prog', id, String(e)); error = 'envoi interrompu, vérifie tes réseaux avant de le relancer' }
  if (!error) { await db('scheduled_posts?id=eq.' + id, { method: 'DELETE' }); return }
  await patch('id=eq.' + id, { error })
  await say(token, '⚠️ Ton post programmé n\'est pas parti : ' + esc(error) + '\n\nIl est gardé, tu peux le reprogrammer.', actions(id))
}
