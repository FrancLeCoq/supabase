// ================================================================
//  xmedia.ts — « Ajout média » sous l'apercu d'un post X (/x) : le bot cherche une image, ou le owner
//  envoie sa photo, sa video ou son GIF. Le media est garde dans le brouillon (photo_file_id) et part
//  avec « X seulement » comme avec « Partout » (boutons pd:*, index.ts).
//    xm:ask | find | own | photo | video | gif | stop | off | back : <brouillon>
//    admin_pending : "xm:<brouillon>:<message de l'apercu>", en attente du fichier.
// ================================================================
import { db, dmOwner, OWNER_ID, setMedia, tg, xKeyboard } from '../_shared/publish.ts'
import { UP_MAX } from '../_shared/uploads.ts'
import { pend } from './heavy.ts'

export const isMedia = (data: string) => /^xm:[a-z]+:\d+$/.test(data)
const GONE = '⚠️ Ce post est déjà publié ou annulé. Relance /x.'
const WANTED: Record<string, string> = {
  photo: '📷 Envoie-moi la photo.', video: '🎬 Envoie-moi la vidéo, ' + UP_MAX + ' Mo au maximum.',
  gif: '🎞️ Envoie-moi le GIF : un fichier .gif, ou un GIF choisi dans Telegram.',
}

export async function mediaButton(token: string, data: string, message: any): Promise<void> {
  const [, action, rawId] = data.split(':'), id = Number(rawId), at = { chat_id: OWNER_ID, message_id: message.message_id }
  const keyboard = (inline_keyboard: any[][]) => tg(token, 'editMessageReplyMarkup', { ...at, reply_markup: { inline_keyboard } })
  const btn = (text: string, next: string) => ({ text, callback_data: next === 'noop' ? next : 'xm:' + next + ':' + id })
  if (action === 'stop') {
    await db('admin_pending?action=like.xm:' + id + ':*', { method: 'DELETE' })
    await tg(token, 'editMessageText', { ...at, text: '👍 Rien d\'ajouté. Ton post t\'attend dans l\'aperçu.' })
    return
  }
  const res = await db('publish_drafts?id=eq.' + id + '&claimed_at=is.null&select=fr,photo_file_id'), d = res ? (await res.json())[0] : null
  if (!d) { if (res) await keyboard([]); await dmOwner(token, res ? GONE : '❌ Souci technique, réessaie dans un instant.'); return }
  const media = String(d.photo_file_id || ''), preview = () => keyboard(xKeyboard(id, d.fr, media))
  if (action === 'ask') await keyboard([[btn('🖼️ Quel média pour ce post ? 👇', 'noop')], [btn(media ? '🔍 Cherche une autre image' : '🔍 Cherche une image pour moi', 'find')], [btn('📎 J\'ajoute le mien', 'own')],
    ...(media ? [[btn('🗑 Retirer le média', 'off')]] : []), [btn('↩️ Retour', 'back')]])
  else if (action === 'own') await keyboard([[btn('📎 Que veux-tu ajouter ? 👇', 'noop')], [btn('📷 Photo', 'photo'), btn('🎬 Vidéo', 'video'), btn('🎞️ GIF', 'gif')], [btn('↩️ Retour', 'ask')]])
  else if (action === 'find') {
    await preview()
    const ok = await db('rpc/call_fn', { method: 'POST', body: JSON.stringify({ p_fn: 'breaking-news', p_body: { image: id, message: message.message_id } }) })
    await dmOwner(token, ok ? '🔍 Je cherche une image pour ton post, une minute environ…' : '❌ Souci technique, réessaie dans un instant.')
  } else if (action === 'off') await setMedia(token, id, message.message_id, '')
  else if (WANTED[action]) {
    await pend('xm:' + id + ':' + message.message_id)
    await preview()
    await dmOwner(token, WANTED[action] + ' Le texte de ton post ne change pas.', [[btn('❌ Annuler', 'stop')]])
  } else await preview()
}

// Fichier recu. target : "<brouillon>:<message de l'apercu>".
export async function attach(token: string, target: string, media: string): Promise<void> {
  const [id, message] = target.split(':').map(Number)
  if (!await setMedia(token, id, message, media)) await dmOwner(token, GONE)
}
