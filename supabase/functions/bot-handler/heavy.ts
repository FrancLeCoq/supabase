// ================================================================
//  heavy.ts — /post, /postprog et media de /x : video de plus de 20 Mo, ou GIF que Telegram n'anime pas.
//  Le bot propose une page d'envoi (GitHub Pages, depot FrancRun) qui depose le fichier dans
//  Supabase et convertit les GIF ; « C'est charge » reprend ensuite le dialogue habituel.
// ================================================================
import { db, dmOwner, OWNER_ID, tg } from '../_shared/publish.ts'
import { isClip, isGif } from '../_shared/social.ts'
import { addUpload, getUpload, inAnHour, patchUpload, readFile, storedMb, type Upload, UP_MAX } from '../_shared/uploads.ts'
import { type Heavy, sendClip, tooLong } from './post.ts'

const PAGE = 'https://franclecoq.github.io/FrancRun/envoi.html'
export type Next = Record<string, (token: string, text: string, media: string) => Promise<unknown>>

export const pend = (action: string) => db('admin_pending?on_conflict=owner_id', { method: 'POST', body: JSON.stringify({ owner_id: String(OWNER_ID), action, created_at: new Date().toISOString() }) }, 'resolution=merge-duplicates,return=minimal')
const say = (token: string, text: string, inline_keyboard?: any[][]) => tg(token, 'sendMessage', { chat_id: OWNER_ID, text, parse_mode: 'HTML', ...(inline_keyboard ? { reply_markup: { inline_keyboard } } : {}) })
const what = (u: { gif: boolean }) => u.gif ? 'le GIF' : 'la vidéo'
const buttons = (u: Upload, seconds = 0) => [
  [{ text: '📤 Envoyer ' + what(u), web_app: { url: PAGE + '?' + new URLSearchParams({ id: String(u.id), type: u.gif ? 'gif' : 'video', ...(seconds ? { s: String(seconds) } : {}) }) } }],
  [{ text: '✅ C\'est chargé', callback_data: 'up:ok:' + u.id }], [{ text: '❌ Annuler', callback_data: 'up:no:' + u.id }]]

// Fichier recu, texte manquant : meme etape pour une video legere ou lourde.
export async function askText(token: string, kind: string, media: string): Promise<void> {
  await pend(kind + ':' + media)
  await say(token, (isGif(media) ? '🎞️ GIF reçu.' : isClip(media) ? '🎬 Vidéo reçue.' : '🖼️ Photo reçue.') + ' Envoie maintenant le texte, en français ou en anglais, ou continue sans texte.',
    [[{ text: '➡️ Continuer sans texte', callback_data: 'post:go' }], [{ text: '❌ Annuler', callback_data: 'post:no' }]])
}

export async function askUpload(token: string, kind: string, text: string, h: Heavy): Promise<void> {
  const long = text ? await tooLong(text) : ''
  if (long) { await dmOwner(token, '❌ ' + long); return }
  const u = await addUpload({ kind: kind as Upload['kind'], text, media: h.media, gif: h.gif })
  if (!u) { await dmOwner(token, '❌ Souci technique, renvoie ' + what(h) + ' dans un instant.'); return }
  await pend('up:' + u.id)
  await say(token, '📦 ' + h.why + '\n\nEnvoie-' + (h.gif ? 'le' : 'la') + ' par ce bouton, ' + UP_MAX + ' Mo maximum' + (h.gif ? '. Il sera converti en vidéo sans son' : '') + '. ' + (text ? 'Ton texte est gardé.' : 'Le texte viendra après.') + '\n\nQuand la page affiche « Envoi terminé », appuie sur « C\'est chargé ».', buttons(u, h.seconds))
}
// Envoi attendu, d'apres admin_pending ("up:7").
export const expected = async (action: string): Promise<Upload | undefined> => { const u = await getUpload(Number(action.slice(3))); return u && !u.done ? u : undefined }
export async function keepText(token: string, u: Upload, text: string): Promise<void> {
  const long = u.kind === 'x' ? '' : await tooLong(text)
  if (long) { await dmOwner(token, '❌ ' + long); return }
  if (u.kind !== 'x' && !await patchUpload('id=eq.' + u.id + '&done=is.false', { text })) { await dmOwner(token, '❌ Texte non enregistré, réessaie.'); return }
  await pend('up:' + u.id)
  await say(token, (u.kind === 'x' ? '📝 Le texte de ton post ne change pas.' : '📝 Texte gardé.') + ' Il ne manque que ' + what(u) + '.', buttons(u))
}

export const isUp = (data: string) => /^up:(ok|no):\d+$/.test(data)
export async function upButton(token: string, data: string, message: any, next: Next): Promise<void> {
  const [, action, rawId] = data.split(':'), id = Number(rawId)
  const keyboard = (inline_keyboard: any[][]) => tg(token, 'editMessageReplyMarkup', { chat_id: OWNER_ID, message_id: message.message_id, reply_markup: { inline_keyboard } })
  const gone = async () => { await keyboard([]); await dmOwner(token, '⚠️ Cet envoi est déjà traité ou a expiré. Relance /post, /postprog ou /x.') }
  const u = await getUpload(id)
  if (!u || u.done) { await gone(); return }
  if (action === 'no') {
    await patchUpload('id=eq.' + id, { done: true, keep_until: new Date().toISOString() })
    await db('admin_pending?action=eq.up:' + id, { method: 'DELETE' })
    await keyboard([]); await dmOwner(token, u.kind === 'x' ? '👍 Rien d\'ajouté. Ton post t\'attend dans l\'aperçu.' : '❌ Post annulé.')
    return
  }
  const mb = await storedMb(id)
  if (!mb) { await dmOwner(token, '⏳ Je n\'ai pas encore reçu ' + what(u) + '. Attends que la page affiche « Envoi terminé », puis appuie de nouveau sur « C\'est chargé ».'); return }
  // Reservation : un double appui ne lance pas deux posts.
  if (!await patchUpload('id=eq.' + id + '&done=is.false', { done: true, ...inAnHour() })) { await gone(); return }
  await keyboard([])
  let media = u.media ? u.media + '|up:' + id : ''
  if (!media) {
    // Pas de version utilisable chez Telegram : le fichier depose lui est envoye. Jusqu'a 20 Mo, il suffit ensuite a tout.
    const blob = await readFile(id), r = blob ? await sendClip(token, blob, u.gif, u.gif ? '🎞️ Aperçu de ton GIF' : '🎬 Aperçu de ta vidéo') : ''
    media = r && mb > 20 ? r + '|up:' + id : r
    if (!media) {
      await patchUpload('id=eq.' + id, { done: false })
      await dmOwner(token, '❌ Telegram n\'arrive pas à lire ce fichier. Renvoie-le par la page, ou essaie avec une autre version. Rien n\'a été publié.')
      await keyboard(buttons(u))
      return
    }
  }
  await db('admin_pending?action=eq.up:' + id, { method: 'DELETE' })
  if (u.text) await next[u.kind](token, u.text, media)
  else await askText(token, u.kind, media)
}
