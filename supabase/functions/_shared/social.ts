// ================================================================
//  _shared/social.ts — socle commun Threads / Facebook / X, Instagram et TikTok (Buffer) : appels a Meta,
//  comptes (coffre Supabase), file d'attente et lien photo.
//
//  La photo est relue chez Telegram par un lien signe et temporaire (servi par
//  la fonction "threads") : aucun stockage, le token du bot n'est jamais expose.
// ================================================================
import { tfetch } from './ai.ts'
import { db } from './publish.ts'

export type Network = 'threads' | 'facebook' | 'buffer'
export const isPhoto = (fileId: string) => !!fileId && !isClip(fileId)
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

export async function loadAccount(name: Network): Promise<any> {
  const res = await db('rpc/social_account', { method: 'POST', body: JSON.stringify({ p_name: name }) })
  const a = res ? await res.json() : null
  return a?.token && a?.id ? a : null
}
export const saveAccount = async (name: Network, a: unknown) => !!await db('rpc/save_social_account', { method: 'POST', body: JSON.stringify({ p_name: name, p_account: a }) })

// fileId : photo Telegram, ou "video:ID" / "animation:ID" (GIF, envoye comme une video).
export const isClip = (fileId: string) => /^(video|animation):/.test(fileId)
// asked : demande par le owner (bouton, /post) -> immediat, il recoit le resultat.
// Sinon : file d'attente, publication 5 a 40 min plus tard (table social_queue).
export async function queuePost(fn: Network, text: string, fileId = '', asked = false, to = ''): Promise<boolean> {
  const body = { text, fileId, asked, ...(to ? { to } : {}) }
  return !!await (asked
    ? db('rpc/call_fn', { method: 'POST', body: JSON.stringify({ p_fn: fn, p_body: body }) })
    : db('social_queue', { method: 'POST', body: JSON.stringify({ fn, body }) }))
}
// Actu automatique, TOUJOURS EN FRANCAIS sur les reseaux (la langue de Telegram ne
// change rien). Instagram ne recoit que les actus avec photo.
// x, threads : textes propres a ces reseaux, si leur mise en page differe.
export async function queueNews(fr: string, fileId = '', x = fr, threads = fr): Promise<void> {
  await queuePost('threads', threads, fileId)
  await queuePost('buffer', x, fileId)
  await queuePost('facebook', fr, fileId)
  if (isPhoto(fileId) && (await loadAccount('buffer'))?.ig) await queuePost('buffer', fr, fileId, false, 'instagram')
}
// Demande du owner (Breaking news perso, /post) : part tout de suite sur chaque
// reseau relie (ou seulement ceux de "only"), en francais. Rend la phrase a ajouter a la confirmation.
export async function publishEverywhere(fr: string, fileId: string, only?: string[]): Promise<string> {
  let nets: [Network, string][] = [['threads', 'Threads'], ['buffer', 'X'], ['facebook', 'Facebook']]
  if (isPhoto(fileId)) nets.push(['buffer', 'Instagram'])
  if (isClip(fileId)) nets.push(['buffer', 'TikTok'])
  if (only) nets = nets.filter((n) => only.includes(n[1]))
  const state = await Promise.all(nets.map(async ([fn, name]) => {
    const acc = await loadAccount(fn), ig = name === 'Instagram', tt = name === 'TikTok'
    return !acc || (ig && !acc.ig) || (tt && !acc.tt) ? 'off' : await queuePost(fn, fr, fileId, true, ig ? 'instagram' : tt ? 'tiktok' : '') ? 'ok' : 'ko'
  }))
  const list = (s: string) => nets.filter((_, i) => state[i] === s).map((n) => n[1]).join(', ')
  return (list('ok') ? '\n🌐 Envoi en cours : ' + list('ok') + '. Tu reçois chaque lien ici.' : '')
    + (list('ko') ? '\n⚠️ Envoi impossible cette fois : ' + list('ko') + '.' : '')
    + (list('off') ? '\n🔌 Pas encore relié : ' + list('off') + '.' : '')
}

export async function sign(value: string): Promise<string> {
  const enc = new TextEncoder()
  const key = await crypto.subtle.importKey('raw', enc.encode(Deno.env.get('CRON_SECRET') || ''), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode('threads-photo:' + value)))
  return [...mac].map((b) => b.toString(16).padStart(2, '0')).join('')
}
export async function photoLink(fileId: string, fit = false): Promise<string> {
  const until = String(Date.now() + 3600000), clip = isClip(fileId)
  fileId = fileId.replace(/^\w+:/, '')
  return Deno.env.get('SUPABASE_URL') + '/functions/v1/threads/' + (clip ? 'video.mp4?' : 'photo.jpg?') + new URLSearchParams({ f: fileId, t: until, s: await sign(fileId + ':' + until), ...(fit ? { fit: '1' } : {}) })
}
