// ================================================================
//  _shared/social.ts — socle commun Threads / Facebook / Instagram, X, TikTok et YouTube (Buffer) : appels a Meta,
//  comptes (coffre Supabase), file d'attente et lien photo.
//
//  La photo est relue chez Telegram par un lien signe et temporaire (servi par
//  la fonction "threads") : aucun stockage, le token du bot n'est jamais expose.
//  Seules les videos de plus de 20 Mo passent par Supabase (uploads.ts).
// ================================================================
import { tfetch } from './ai.ts'
import { db, dmOwner } from './publish.ts'
import { getUpload, readLink, uploadOf } from './uploads.ts'

export type Network = 'threads' | 'facebook' | 'buffer'
export type Vault = Network | 'instagram'
export interface Reply { data: any; error: string; expired: boolean }

export async function meta(url: string, params: Record<string, string>, method = 'GET', ms = 25000): Promise<Reply> {
  try {
    const q = new URLSearchParams(params)
    const res = method === 'GET' ? await tfetch(url + '?' + q, {}, ms) : await tfetch(url, { method, body: q }, ms)
    const data = await res.json().catch(() => null)
    if (res.ok && data) return { data, error: '', expired: false }
    const e = data?.error || {}
    return { data: null, error: String(e.error_user_msg || e.message || 'HTTP ' + res.status).slice(0, 200), expired: e.code === 190 }
  } catch (_) { return { data: null, error: 'Meta ne répond pas', expired: false } }
}

// Code 190 : jeton perime, ou compte bloque par Meta tant que son proprietaire n'a pas suivi ses instructions.
export const accessError = (error: string, command: string, site: string) => /log in to|instructions given/i.test(error)
  ? 'Meta attend une action sur ton compte. Ouvre ' + site + ' dans un navigateur, connecte-toi et suis ses instructions. Ensuite tout repart seul, sauf si je te redemande un jeton'
  : 'jeton expiré, refais ' + command
export async function loadAccount(name: Vault): Promise<any> {
  const res = await db('rpc/social_account', { method: 'POST', body: JSON.stringify({ p_name: name }) })
  const a = res ? await res.json() : null
  return a?.token && a?.id ? a : null
}
export const saveAccount = async (name: Vault, a: unknown) => !!await db('rpc/save_social_account', { method: 'POST', body: JSON.stringify({ p_name: name, p_account: a }) })

// Instagram : en direct, sinon par Buffer.
export const hasInstagram = async () => !!(await loadAccount('instagram') || (await loadAccount('buffer'))?.ig)

// fileId : photo Telegram, ou "video:ID" / "animation:ID" (GIF, envoye comme une video).
// "animation:ID|GIF" garde en plus le fichier .gif d'origine, pour les reseaux qui l'acceptent.
export const isClip = (fileId: string) => /^(video|animation):/.test(fileId)
export const isGif = (fileId: string) => fileId.startsWith('animation:')
export const gifOf = (fileId: string) => fileId.match(/^animation:[^|]+\|(?!up:|cp:)([^|]+)/)?.[1] || ''
// asked : demande du owner -> immediat, resultat note dans son bilan (report.ts).
// Sinon : file d'attente, publication 5 a 40 min plus tard (table social_queue).
export async function queuePost(fn: Network, text: string, fileId = '', asked?: { to: string; report: number }, to = asked?.to): Promise<boolean> {
  const body = { text, fileId, ...(to ? { to } : {}), ...(asked ? { asked: true, report: asked.report } : {}) }
  return !!await (asked
    ? db('rpc/call_fn', { method: 'POST', body: JSON.stringify({ p_fn: fn, p_body: body }) })
    : db('social_queue', { method: 'POST', body: JSON.stringify({ fn, body }) }))
}
export const saveResult = (id: number, name: string, result: { link?: string; error?: string }) => db('rpc/post_result', { method: 'POST', body: JSON.stringify({ p_id: id, p_name: name, p_result: result }) })
export interface Result { link: string; error: string; connected: boolean }
// Publie, puis rend compte : dans le bilan si le owner l'a demande, sinon un
// message seulement en cas d'echec (actu automatique).
export async function deliver(token: string, name: string, body: any, run: () => Promise<Result>, text: string): Promise<void> {
  let r: Result
  try { r = await run() } catch (e) { console.error(name, 'exception', String(e)); r = { link: '', error: 'souci technique, vérifie avant de renvoyer', connected: false } }
  console.log(name, r.link || r.error)
  if (body?.report) await saveResult(Number(body.report), name, r.link ? { link: r.link } : { error: r.error })
  else if (!r.link && (body?.asked || r.connected)) await dmOwner(token, '⚠️ ' + name + ' : ' + r.error + '.\n\n' + text)
}
// Actu automatique, TOUJOURS EN FRANCAIS sur les reseaux (la langue de Telegram ne
// change rien). Instagram ne recoit que les actus avec photo.
// x, threads : textes propres a ces reseaux, si leur mise en page differe. Avec X payant (/xp), X recoit full, le texte entier.
export async function queueNews(fr: string, fileId = '', x = fr, threads = fr, full = fr): Promise<void> {
  await queuePost('threads', threads, fileId)
  await queuePost('buffer', (await loadAccount('buffer'))?.paid ? full : x, fileId)
  await queuePost('facebook', fr, fileId)
  if (fileId && await hasInstagram()) await queuePost('buffer', fr, fileId, undefined, 'instagram')
}

export async function sign(value: string): Promise<string> {
  const enc = new TextEncoder()
  const key = await crypto.subtle.importKey('raw', enc.encode(Deno.env.get('CRON_SECRET') || ''), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode('threads-photo:' + value)))
  return [...mac].map((b) => b.toString(16).padStart(2, '0')).join('')
}
// "gif:ID" : lien vers le fichier .gif lui-meme.
export async function photoLink(fileId: string, fit = false): Promise<string> {
  const up = uploadOf(fileId), stored = up ? (await getUpload(up))?.link || await readLink(up) : ''
  if (stored) return stored
  // Simple copie deja effacee (nouvel essai tardif) : la video se relit encore chez Telegram.
  if (up && !fileId.includes('|cp:')) throw new Error('video deposee illisible')
  const until = String(Date.now() + 3600000), name = isClip(fileId) ? 'video.mp4' : fileId.startsWith('gif:') ? 'animation.gif' : 'photo.jpg'
  fileId = fileId.replace(/^\w+:/, '').split('|')[0]
  return Deno.env.get('SUPABASE_URL') + '/functions/v1/threads/' + name + '?' + new URLSearchParams({ f: fileId, t: until, s: await sign(fileId + ':' + until), ...(fit ? { fit: '1' } : {}) })
}
