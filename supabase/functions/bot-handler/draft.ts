// ================================================================
//  draft.ts — actu prete a publier : /postauto (rubriques, people, post fun, tendance),
//  et actus automatiques a valider. Sous l'apercu (sendDraft) :
//    1. avec ou sans image. Avec : le owner envoie sa photo, sa video ou son GIF, garde la photo
//       trouvee avec l'actu, ou en fait chercher une ;
//    2. ou publier : les cases de /post (boutons pr:*, choiceKeyboard), tout de suite ou plus tard (prog.ts).
//    nw:img | txt | keep | find | back : <brouillon> ; nw:edit : retouche du texte (retouch.ts) ; pd:no annule.
//    Resultats et calendriers de course (html false) : l'image du bot est deja prete, « Publier » mene droit au 2.
//    La photo choisie recoit le titre de l'actu, son auteur et le filigrane (photo-title.ts) ; nw:bare | tag : sans titre, ou avec.
//    admin_pending : "nw:<brouillon>", en attente du fichier.
//  Reseaux toujours en francais ; Telegram dans les deux langues.
// ================================================================
import { esc, stripTags } from '../_shared/ai.ts'
import { db, dmOwner, newsRows, noCredit, OWNER_ID, quietPhoto, sendPhoto, tg, withCredit } from '../_shared/publish.ts'
import { enTitle, frTitle, titled } from '../_shared/photo-title.ts'
import { isClip, isGif } from '../_shared/social.ts'
import { TOPICS } from '../_shared/topics.ts'
import { UP_MAX } from '../_shared/uploads.ts'
import { pend } from './heavy.ts'
import { choiceKeyboard, publishPost, send, WHERE } from './post.ts'

export interface Row { id: number; en: string; fr: string; html: boolean; thread_id: number; photo_file_id: string | null; log_slot: string | null; log_text: string | null; sources: any[] | null; title?: Title | null; pin?: boolean }
// Titre de la photo. frPhoto, enPhoto : la photo choisie avec son titre ; bare : la meme sans titre. L'auteur et le filigrane sont sur les trois.
// raw, by : la photo d'origine et son credit, pour reecrire le titre apres une retouche. name : titre du bilan d'une course.
export interface Title { en: string; fr: string; bare?: string; frPhoto?: string; enPhoto?: string; raw?: string; by?: string; name?: string }
// signed : photo deja prete, send() n'y ajoute rien. photoEn : son titre en anglais, pour Telegram.
const tagged = (d: Row): { photoEn?: string; signed?: boolean } => !d.photo_file_id ? {} : d.title?.frPhoto === d.photo_file_id ? { photoEn: d.title.enPhoto, signed: true } : d.title?.bare === d.photo_file_id ? { signed: true } : {}
// Ce que send() doit savoir de plus, tout de suite ou a l'heure programmee.
export const extras = (d: Row): { photoEn?: string; signed?: boolean; html?: boolean; pin?: number } => ({ ...tagged(d), ...(d.html === false ? { html: false } : {}), ...(d.pin ? { pin: Number(d.thread_id) } : {}) })
export const GONE = '⚠️ Cette actu est déjà publiée ou annulée. Relance la commande.'
export const open = (id: number) => 'publish_drafts?id=eq.' + id + '&claimed_at=is.null'
// Titre du bilan. Slot "post" : le texte du post fun, compte comme un post du owner.
export const titleOf = (d: Row) => ({ x_post: 'Post X', people: 'Actu people', post: 'Post fun' } as Record<string, string>)[d.log_slot || ''] || d.title?.name || 'Breaking news'
export const homeOf = (d: Row) => d.log_slot === 'post' ? 'fr' as const : 'en' as const   // langue affichee d'abord sur Telegram
// Un /post n'a que son texte, dans en ; une actu a toujours ses deux langues.
export const plain = (d: Row) => stripTags(d.fr)
// Case cochee d'office : le sujet de la commande, ou X pour un post X. Tout reste modifiable.
const start = (d: Row) => d.log_slot === 'x_post' ? 4 : 1 | Math.max(0, TOPICS.findIndex((t) => t.threadId === Number(d.thread_id) && !t.chatId)) << 8

export const placesKeyboard = (d: Row, mask: number) => d.fr ? choiceKeyboard(d.id, mask, d.photo_file_id || '', plain(d), 'news') : choiceKeyboard(d.id, mask, d.photo_file_id || '', d.en || '')
const head = (media: string) => !media ? '📝 Sans image.' : isGif(media) ? '🎞️ Avec le GIF.' : isClip(media) ? '🎬 Avec la vidéo.' : '🖼️ Avec la photo.'
// Message « ou publier », tel qu'il etait avant « Publier plus tard ».
export const places = async (d: Row, mask: number) => ({ text: (d.fr ? head(d.photo_file_id || '') + '\n\n' : '') + WHERE(d.photo_file_id || '', d.fr ? plain(d) : d.en || ''), reply_markup: await placesKeyboard(d, mask) })
export async function publishDraft(token: string, d: Row, mask: number): Promise<boolean> {
  if (!d.fr) return publishPost(token, d.en, d.photo_file_id || '', mask)
  const error = await send(token, { home: homeOf(d), en: d.en, fr: d.fr, net: d.fr, ...extras(d), log: { slot: d.log_slot || '', text: d.log_text || '' } }, d.photo_file_id || '', mask, titleOf(d))
  if (error) await dmOwner(token, '❌ ' + error + ' Rien n\'a été publié.')
  return !error
}
// Plus rien n'est attendu pour ce brouillon : ni fichier, ni date, ni texte.
export const forget = (id: number) => Promise.all(['eq.nw:' + id, 'like.later:' + id + ':*', 'like.edit:' + id + ':*'].map((f) => db('admin_pending?action=' + f, { method: 'DELETE' })))

// Le dernier message du dialogue change sur place ; sous l'apercu ou une image, un nouveau le suit. Rend le numero du message.
async function show(token: string, message: any, text: string, inline_keyboard: any[][]): Promise<number> {
  const at = { chat_id: OWNER_ID, message_id: message?.message_id }
  if (message?.text && !/^(Aperçu|😂)/u.test(message.text) && await tg(token, 'editMessageText', { ...at, text, reply_markup: { inline_keyboard } })) return at.message_id
  // Post fun : le lien du post reste, il sert a recuperer la video.
  const kept = (message?.reply_markup?.inline_keyboard || []).map((r: any[]) => r.filter((b) => !/^(nw|pd|xm):/.test(b.callback_data || ''))).filter((r: any[]) => r.length)
  if (message) await tg(token, 'editMessageReplyMarkup', { ...at, reply_markup: { inline_keyboard: kept } })
  return Number((await tg(token, 'sendMessage', { chat_id: OWNER_ID, text, reply_markup: { inline_keyboard } }))?.message_id) || 0
}
// Sous la photo : le titre s'enleve et se remet d'un bouton.
const WITH = '🏷️ La photo, avec son titre.', WITHOUT = '🖼️ La photo, sans titre.'
const titleRow = (id: number, on: boolean) => ({ inline_keyboard: [[on ? { text: '🚫 Enlever le titre', callback_data: 'nw:bare:' + id } : { text: '🏷️ Remettre le titre', callback_data: 'nw:tag:' + id }]] })
// Prepare la photo choisie, avec et sans titre, et la montre au owner. Rend ses versions, ou null : la photo reste telle quelle.
export async function putTitle(token: string, id: number, t: Title, media: string, credit: string): Promise<Title | null> {
  const [fr, en, plain] = await titled(token, { url: media }, [frTitle(t), enTitle(t), ''], credit), bare = fr && plain ? await quietPhoto(token, plain) : ''
  const sent = bare ? await sendPhoto(token, OWNER_ID, fr, WITH, { reply_markup: titleRow(id, true) }) : null
  if (!sent?.fileId) return null
  return { en: t.en, fr: t.fr, bare, frPhoto: sent.fileId, enPhoto: en ? await quietPhoto(token, en) : '', raw: media, by: credit }
}
// Media retenu ('' : aucun), puis les cases. L'auteur de la photo n'est dans le texte que s'il n'a pas pu etre ecrit dessus.
async function choose(token: string, d: Row, message: any, media: string, credit = ''): Promise<void> {
  let title: Title | null = null
  if (media && !isClip(media) && d.title?.fr) {
    const wait = await show(token, message, '🏷️ J\'écris le titre sur la photo…', [])
    title = await putTitle(token, d.id, d.title, media, credit)
    message = title ? null : { text: '🏷️', message_id: wait }
    if (title && wait) await tg(token, 'deleteMessage', { chat_id: OWNER_ID, message_id: wait })
  }
  const by = title ? '' : credit, text = { en: withCredit(noCredit(d.en), by), fr: withCredit(noCredit(d.fr), by) }
  const res = await db(open(d.id), { method: 'PATCH', body: JSON.stringify({ photo_file_id: title?.frPhoto || media || null, ...(title ? { title } : {}), ...text }) }, 'return=representation'), saved: Row | undefined = res ? (await res.json())[0] : undefined
  if (!saved) { await dmOwner(token, GONE); return }
  const next = await places(saved, start(saved))
  await show(token, message, next.text, next.reply_markup.inline_keyboard)
}
// La photo change sur place ; le choix des reseaux, plus bas, reste valable.
async function switchTitle(token: string, d: Row, message: any, on: boolean): Promise<void> {
  const file = on ? d.title?.frPhoto : d.title?.bare
  if (!file || !d.photo_file_id || ![d.title?.frPhoto, d.title?.bare].includes(d.photo_file_id)) { await dmOwner(token, '⚠️ Cette photo n\'est plus celle de l\'actu.'); return }
  const res = await db(open(d.id), { method: 'PATCH', body: JSON.stringify({ photo_file_id: file }) }, 'return=representation')
  if (!res || !(await res.json()).length) { await dmOwner(token, GONE); return }
  await tg(token, 'editMessageMedia', { chat_id: OWNER_ID, message_id: message.message_id, media: { type: 'photo', media: file, caption: on ? WITH : WITHOUT }, reply_markup: titleRow(d.id, on) })
}

// Boutons des apercus envoyes avant le 02/01/2027 : ils menent au nouveau dialogue (a retirer mi-janvier).
const now = (data: string) => data.replace(/^pd:img:/, 'nw:keep:').replace(/^pd:txt:/, 'nw:txt:').replace(/^pd:(aimg|thr):/, 'nw:img:').replace(/^pd:(atxt|x):/, 'nw:txt:').replace(/^xm:[a-z]+:/, 'nw:img:')
export const isDraft = (data: string) => /^nw:(img|txt|keep|find|back|bare|tag):\d+$/.test(now(data))
export async function draftButton(token: string, data: string, message: any): Promise<void> {
  const [, action, rawId] = now(data).split(':'), id = Number(rawId), btn = (text: string, next: string) => [{ text, callback_data: 'nw:' + next + ':' + id }]
  const res = await db(open(id)), d: Row | undefined = res ? (await res.json())[0] : undefined
  if (!d) { if (res) await tg(token, 'editMessageReplyMarkup', { chat_id: OWNER_ID, message_id: message.message_id, reply_markup: { inline_keyboard: [] } }); await dmOwner(token, res ? GONE : '❌ Souci technique, réessaie dans un instant.'); return }
  if (action === 'bare' || action === 'tag') return switchTitle(token, d, message, action === 'tag')
  const found = (d.sources || []).filter((s) => s.photo).at(-1), race = d.html === false
  if (action === 'img') {
    await pend('nw:' + id)
    await show(token, message, '📎 Envoie-moi ta photo, ta vidéo ou ton GIF, ' + UP_MAX + ' Mo au maximum.\n\nLe texte de l\'actu ne change pas.',
      [...(found ? [btn(race ? '✅ Garder l\'image du bot' : '✅ Garder la photo trouvée', 'keep')] : []), ...(race ? [] : [btn(found ? '🔍 Cherche une autre image' : '🔍 Cherche une image pour moi', 'find')]), btn('↩️ Retour', 'back')])
  } else if (action === 'find') {
    await pend('nw:' + id)
    await show(token, message, '🔍 Je cherche une image, une minute environ…\n\nTu peux aussi m\'envoyer la tienne.', [btn('↩️ Retour', 'back')])
    if (!await db('rpc/call_fn', { method: 'POST', body: JSON.stringify({ p_fn: 'breaking-news', p_body: { image: id } }) })) await dmOwner(token, '❌ Souci technique, réessaie dans un instant.')
  } else {
    await forget(id)
    if (action === 'back' || (action === 'keep' && !found)) await show(token, message, '🖼️ On publie avec ou sans image ?', newsRows(id))
    else await choose(token, d, message, action === 'keep' ? found.photo : '', action === 'keep' ? found.credit : '')
  }
}
// Fichier recu pour le brouillon ; media vide : envoi annule, retour au premier choix.
export async function attach(token: string, id: string, media: string): Promise<void> {
  const res = await db(open(Number(id))), d: Row | undefined = res ? (await res.json())[0] : undefined
  if (!d) await dmOwner(token, GONE)
  else if (media) await choose(token, d, null, media)
  else await show(token, null, '👍 Rien d\'ajouté. On publie avec ou sans image ?', newsRows(d.id))
}
