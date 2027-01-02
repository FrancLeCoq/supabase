// ================================================================
//  _shared/social.ts — socle commun Threads / Facebook / Instagram, X, TikTok et YouTube (Buffer) : appels a Meta,
//  comptes (coffre Supabase), file d'attente et lien photo.
//
//  La photo est relue chez Telegram par un lien signe et temporaire (servi par
//  la fonction "threads") : aucun stockage, le token du bot n'est jamais expose.
//  Seules les videos de plus de 20 Mo passent par Supabase (uploads.ts).
// ================================================================
import { tfetch } from './ai.ts'
import { copyTag, openOn } from './feeds.ts'
import { enTitle, frTitle, type Tag, titled } from './photo-title.ts'
import { fileUrl } from './podcast.ts'
import { db, dmOwner, type Lang, noCredit, type Photo, postI18n, quietPhoto } from './publish.ts'
import { getUpload, readLink, uploadOf } from './uploads.ts'

export type Network = 'threads' | 'facebook' | 'buffer'
export type Vault = Network | 'instagram'
export interface Reply { data: any; error: string; expired: boolean }

export async function meta(url: string, params: Record<string, string>, method = 'GET', ms = 25000): Promise<Reply> {
  try {
    const q = new URLSearchParams(params)
    const res = await (method === 'POST' ? tfetch(url, { method, body: q }, ms) : tfetch(url + '?' + q, method === 'GET' ? {} : { method }, ms))
    const data = await res.json().catch(() => null)
    if (res.ok && data) return { data, error: '', expired: false }
    const e = data?.error || {}
    return { data: null, error: String(e.error_user_msg || e.message || 'HTTP ' + res.status).slice(0, 200), expired: e.code === 190 }
  } catch (_) { return { data: null, error: 'Meta ne répond pas', expired: false } }
}

// Code 190 : jeton perime, ou compte bloque par Meta tant que son proprietaire n'a pas suivi ses instructions.
export const accessError = (error: string, site: string) => /log in to|instructions given/i.test(error)
  ? 'Meta attend une action sur ton compte. Ouvre ' + site + ' dans un navigateur, connecte-toi et suis ses instructions. Ensuite tout repart seul, sauf si je te redemande un jeton'
  : 'jeton expiré, donne-m\'en un nouveau avec /reseaux'
export async function loadAccount(name: Vault): Promise<any> {
  const res = await db('rpc/social_account', { method: 'POST', body: JSON.stringify({ p_name: name }) })
  const a = res ? await res.json() : null
  return a?.token && a?.id ? a : null
}
export const saveAccount = async (name: Vault, a: unknown) => !!await db('rpc/save_social_account', { method: 'POST', body: JSON.stringify({ p_name: name, p_account: a }) })

// -- /delete : publications recentes, relues chez le reseau lui-meme --
// sending : pas encore en ligne. hand : pourquoi le bot ne peut pas supprimer lui-meme, '' s'il le peut.
export interface Found { id: string; text: string; at: string; link: string; sending?: boolean }
// scopes : autorisations du jeton, vide si Meta ne les dit pas.
export interface Rights { hand: string; scopes: string[] }
export interface Recent extends Rights { posts: Found[]; error: string; expired?: boolean }
export const NOTHING: Recent = { posts: [], error: '', hand: '', scopes: [] }
// hand : l'autorisation need, si elle manque au jeton.
export async function rights(base: string, token: string, need: string): Promise<Rights> {
  const list = (await meta(base + 'debug_token', { input_token: token, access_token: token })).data?.data?.scopes, scopes: string[] = Array.isArray(list) ? list : []
  return { hand: scopes.length && !scopes.includes(need) ? need : '', scopes }
}
// Rapport du soir : une ligne par reseau.
export const DAY = () => Date.now() - 86400000
export const published = (name: string, n: number) => name + ' : ' + n + (n > 1 ? ' publiés' : ' publié') + ' sur 24 h'
export const dayLine = (name: string, site: string, r: Recent): string[] => [r.error ? '⚠️ ' + name + ' : ' + (r.expired ? accessError(r.error, site) : r.error) : '✅ ' + published(name, r.posts.length)]
// '' si c'est supprime, sinon la raison.
export async function erase(url: string, token: string): Promise<string> {
  const r = await meta(url, { access_token: token }, 'DELETE')
  return r.data && r.data.success !== false ? '' : r.expired ? 'jeton expiré, donne-m\'en un nouveau avec /reseaux' : r.error || 'refus sans explication'
}

// Instagram : en direct, sinon par Buffer.
export const hasInstagram = async () => !!(await loadAccount('instagram') || (await loadAccount('buffer'))?.ig)

// fileId : photo Telegram, ou "video:ID" / "animation:ID" (GIF, envoye comme une video).
// "video:pod:NOM" : la video d'un podcast, deja publique (podcast/clip.ts).
// "animation:ID|GIF" garde en plus le fichier .gif d'origine, pour les reseaux qui l'acceptent.
export const isClip = (fileId: string) => /^(video|animation):/.test(fileId)
export const isGif = (fileId: string) => fileId.startsWith('animation:')
export const gifOf = (fileId: string) => fileId.match(/^animation:[^|]+\|(?!up:|cp:)([^|]+)/)?.[1] || ''
// asked : demande du owner -> immediat, resultat note dans son bilan (report.ts).
// Sinon : file d'attente, publication 5 a 40 min plus tard (table social_queue).
// copy : « rubrique-plateforme » d'une actu automatique, pour que /stop retrouve ce qui attend encore.
export async function queuePost(fn: Network, text: string, fileId = '', asked?: { to: string; report: number; ai?: boolean }, to = asked?.to, copy = ''): Promise<boolean> {
  const body = { text, fileId, ...(to ? { to } : {}), ...(copy ? { copy } : {}), ...(asked ? { asked: true, report: asked.report } : {}), ...(asked?.ai ? { ai: true } : {}) }
  return !!await (asked
    ? db('rpc/call_fn', { method: 'POST', body: JSON.stringify({ p_fn: fn, p_body: body }) })
    : db('social_queue', { method: 'POST', body: JSON.stringify({ fn, body }) }))
}
export const saveResult = (id: number, name: string, result: { link?: string; error?: string; ai?: Ai; remind?: boolean }) => db('rpc/post_result', { method: 'POST', body: JSON.stringify({ p_id: id, p_name: name, p_result: result }) })
// Mention « contenu IA » demandee par le owner. ok : donnee au reseau ; todo : a refaire au bilan (Facebook) ; hand : refusee, a mettre a la main.
export type Ai = 'ok' | 'todo' | 'hand'
// remind : rien n'est publie, Buffer a envoye un rappel sur le telephone du owner (YouTube).
export interface Result { link: string; error: string; connected: boolean; ai?: Ai; remind?: boolean }
// Publie, puis rend compte : dans le bilan si le owner l'a demande, sinon un
// message seulement en cas d'echec (actu automatique).
export async function deliver(token: string, name: string, body: any, run: () => Promise<Result>, text: string): Promise<void> {
  let r: Result
  try { r = await run() } catch (e) { console.error(name, 'exception', String(e)); r = { link: '', error: 'souci technique, vérifie avant de renvoyer', connected: false } }
  console.log(name, r.link || r.error)
  if (body?.report) await saveResult(Number(body.report), name, r.link ? { link: r.link, ...(r.ai ? { ai: r.ai } : {}), ...(r.remind ? { remind: true } : {}) } : { error: r.error })
  else if (!r.link && (body?.asked || r.connected)) await dmOwner(token, '⚠️ ' + name + ' : ' + r.error.replace(/[.\s]+$/, '') + '.\n\n' + text)
}
// Actu automatique : Telegram d'abord, puis les reseaux, TOUJOURS EN FRANCAIS (la langue de Telegram ne
// change rien), partout ou /stop laisse la rubrique ouverte. false : rien n'est parti.
// nets : textes propres aux reseaux, si leur mise en page differe. Avec X payant (/reseaux), X recoit full, le texte entier.
// Instagram ne recoit que les actus avec photo.
export async function publishNews(token: string, feed: string, o: { threadId: number; photo: Photo; home?: Lang; en: string; fr: string; tag?: Tag; credit?: string }, nets: { fr?: string; x?: string; threads?: string; full?: string } = {}): Promise<boolean> {
  const on = await openOn(feed), fr = nets.fr || o.fr
  if (!on.size) return false
  // Titre sur la photo : dans la langue du sujet sur Telegram, en francais sur les reseaux. solo : la meme image pour les deux.
  // L'auteur est ecrit dessus : il quitte alors le texte.
  const tg = on.has('tg'), home = o.home || 'en', solo = tg && home === 'fr', abroad = on.size > (tg ? 1 : 0)
  // La version francaise sert aux reseaux ; le site web montre chaque langue a ses visiteurs, d'ou l'anglaise pour un sujet francais.
  const [here, french, english] = o.photo ? await titled(token, o.photo, [tg ? home === 'fr' ? frTitle(o.tag) : enTitle(o.tag) : null, !solo && (abroad || o.tag?.fr) ? frTitle(o.tag) : null, solo && o.tag?.en ? enTitle(o.tag) : null], o.credit) : []
  const apart = o.photo && !solo && (french || abroad && (here || !tg)) ? await quietPhoto(token, french || o.photo) : '', ours = english ? await quietPhoto(token, english) : ''
  let fileId = apart
  if (tg) {
    const sent = await postI18n(token, { ...o, photo: here || o.photo, ...(here ? { en: noCredit(o.en), fr: noCredit(o.fr) } : {}), ...(french && apart || ours ? { photos: { ...(french && apart ? { fr: apart } : {}), ...(ours ? { en: ours } : {}) } } : {}) })
    if (!sent.id) return false
    fileId = sent.fileId && (apart || sent.fileId)
  }
  const text = (solo ? here : french) ? noCredit(fr) : fr
  const copy = async (net: string, fn: Network, words: string, to?: string) => { if (on.has(net)) await queuePost(fn, words, fileId, undefined, to, copyTag(feed, net)) }
  await copy('threads', 'threads', nets.threads || text)
  await copy('x', 'buffer', (await loadAccount('buffer'))?.paid ? nets.full || text : nets.x || text)
  await copy('facebook', 'facebook', text)
  if (fileId && await hasInstagram()) await copy('instagram', 'buffer', text, 'instagram')
  return true
}

export async function sign(value: string): Promise<string> {
  const enc = new TextEncoder()
  const key = await crypto.subtle.importKey('raw', enc.encode(Deno.env.get('CRON_SECRET') || ''), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode('threads-photo:' + value)))
  return [...mac].map((b) => b.toString(16).padStart(2, '0')).join('')
}
// "gif:ID" : lien vers le fichier .gif lui-meme.
export async function photoLink(fileId: string, fit = false): Promise<string> {
  const pod = fileId.match(/^video:pod:([\w.-]+)$/); if (pod) return fileUrl(pod[1])
  const up = uploadOf(fileId), stored = up ? (await getUpload(up))?.link || await readLink(up) : ''
  if (stored) return stored
  // Simple copie deja effacee (nouvel essai tardif) : la video se relit encore chez Telegram.
  if (up && !fileId.includes('|cp:')) throw new Error('video deposee illisible')
  const until = String(Date.now() + 3600000), name = isClip(fileId) ? 'video.mp4' : fileId.startsWith('gif:') ? 'animation.gif' : 'photo.jpg'
  fileId = fileId.replace(/^\w+:/, '').split('|')[0]
  return Deno.env.get('SUPABASE_URL') + '/functions/v1/threads/' + name + '?' + new URLSearchParams({ f: fileId, t: until, s: await sign(fileId + ':' + until), ...(fit ? { fit: '1' } : {}) })
}
