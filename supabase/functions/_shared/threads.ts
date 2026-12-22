// ================================================================
//  _shared/threads.ts — publication sur Threads (toujours en francais).
//
//  queueThreads() confie le post a la fonction "threads", qui a tout son temps
//  (Meta demande d'attendre le traitement de la photo avant de publier).
//  La photo est relue chez Telegram par un lien signe et temporaire :
//  aucun stockage Supabase, et le token du bot n'est jamais expose.
// ================================================================
import { stripTags, tfetch } from './ai.ts'
import { db } from './publish.ts'

const API = 'https://graph.threads.net/'
const MAX = 500
const RENEW_MS = 7 * 86400000

export interface Account { token: string; id: string; username: string; renewed_at: string }
type Reply = { data: any; error: string; expired: boolean }

async function call(path: string, params: Record<string, string>, method = 'GET'): Promise<Reply> {
  try {
    const q = new URLSearchParams(params)
    const res = method === 'GET' ? await tfetch(API + path + '?' + q, {}, 25000) : await tfetch(API + path, { method, body: q }, 25000)
    const data = await res.json().catch(() => null)
    if (res.ok && data) return { data, error: '', expired: false }
    const e = data?.error || {}
    return { data: null, error: String(e.error_user_msg || e.message || 'HTTP ' + res.status).slice(0, 200), expired: e.code === 190 }
  } catch (_) { return { data: null, error: 'Threads ne répond pas', expired: false } }
}

// -- Compte -----------------------------------------------------
export async function account(): Promise<Account | null> {
  const res = await db('rpc/threads_account', { method: 'POST', body: '{}' })
  const a = res ? await res.json() : null
  return a?.token && a?.id ? a : null
}
const save = async (a: Account) => !!await db('rpc/save_threads_account', { method: 'POST', body: JSON.stringify({ p_account: a }) })

// Le jeton dure 60 jours : il est renouvele chaque semaine, au fil des posts.
async function renew(a: Account): Promise<Account> {
  if (Date.now() - Date.parse(a.renewed_at) < RENEW_MS) return a
  const r = await call('refresh_access_token', { grant_type: 'th_refresh_token', access_token: a.token })
  if (!r.data?.access_token) { console.error('threads: renouvellement refuse', r.error); return a }
  const next = { ...a, token: r.data.access_token, renewed_at: new Date().toISOString() }
  await save(next)
  return next
}

// Relie le compte. secret (facultatif) : cle de l'application Threads, qui
// transforme un jeton court (1 h) en jeton de 60 jours ; elle n'est pas gardee.
export async function connect(token: string, secret = ''): Promise<{ username: string; error: string }> {
  const no = (error: string) => ({ username: '', error })
  if (secret) {
    const r = await call('access_token', { grant_type: 'th_exchange_token', client_secret: secret, access_token: token })
    if (!r.data?.access_token) return no(r.error)
    token = r.data.access_token
  }
  const me = await call('v1.0/me', { fields: 'id,username', access_token: token })
  if (!me.data?.id) return no(me.error)
  const info = await call('v1.0/debug_token', { input_token: token, access_token: token })
  const ends = Number(info.data?.data?.expires_at) || 0
  if (ends && ends * 1000 - Date.now() < 2 * 86400000) return no('ce jeton expire dans moins de 2 jours. Renvoie <code>/threads JETON CLE_SECRETE</code>, avec la clé secrète de l\'application Threads : je l\'échangerai contre un jeton de 60 jours')
  const scopes = info.data?.data?.scopes
  if (Array.isArray(scopes) && !scopes.includes('threads_content_publish')) return no('il manque l\'autorisation threads_content_publish')
  const ok = await save({ token, id: String(me.data.id), username: String(me.data.username || ''), renewed_at: new Date().toISOString() })
  return ok ? { username: String(me.data.username || me.data.id), error: '' } : no('enregistrement impossible')
}

// -- Texte : 500 caracteres max (un emoji compte pour ses octets UTF-8) ------
export const size = (s: string) => {
  let n = 0
  for (const c of s) n += /[\p{Extended_Pictographic}\p{Regional_Indicator}\u200d\ufe0f]/u.test(c) ? new TextEncoder().encode(c).length : c.length
  return n
}
export function threadsText(html: string, photo: boolean): string {
  const full = stripTags(html).trim()
  const cut = full.match(/\n\n(📷 [^\n]*)$/)
  const credit = photo && cut ? '\n\n' + cut[1] : ''
  let body = cut ? full.slice(0, cut.index) : full
  if (size(body + credit) <= MAX) return body + credit
  const chars = [...body]
  while (size(chars.join('') + '…' + credit) > MAX) chars.pop()
  body = chars.join('')
  // Coupe a la derniere phrase complete si elle est proche, sinon au dernier mot.
  const end = body.lastIndexOf('. ') + 1
  body = end > body.length - 160 ? body.slice(0, end) : body.replace(/\s+\S*$/, '') + '…'
  return body.trim() + credit
}

// -- Photo : lien signe vers la fonction "threads" ----------------
export async function sign(value: string): Promise<string> {
  const enc = new TextEncoder()
  const key = await crypto.subtle.importKey('raw', enc.encode(Deno.env.get('CRON_SECRET') || ''), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode('threads-photo:' + value)))
  return [...mac].map((b) => b.toString(16).padStart(2, '0')).join('')
}
export async function photoLink(fileId: string): Promise<string> {
  const until = String(Date.now() + 3600000)
  return Deno.env.get('SUPABASE_URL') + '/functions/v1/threads?' + new URLSearchParams({ f: fileId, t: until, s: await sign(fileId + ':' + until) })
}

// -- Publication ------------------------------------------------
async function container(a: Account, text: string, image: string): Promise<{ id: string; error: string; expired: boolean }> {
  const r = await call('v1.0/' + a.id + '/threads', { media_type: image ? 'IMAGE' : 'TEXT', text, ...(image ? { image_url: image } : {}), access_token: a.token }, 'POST')
  if (!r.data?.id) return { id: '', error: r.error, expired: r.expired }
  const id = String(r.data.id)
  for (let i = 0; i < 15; i++) {
    await new Promise((ok) => setTimeout(ok, i ? 5000 : 3000))
    const s = await call('v1.0/' + id, { fields: 'status,error_message', access_token: a.token })
    const status = String(s.data?.status || '')
    if (status === 'FINISHED') return { id, error: '', expired: false }
    if (status === 'ERROR' || status === 'EXPIRED') return { id: '', error: String(s.data.error_message || status), expired: false }
  }
  return { id: '', error: 'traitement trop long', expired: false }
}
export async function publish(html: string, fileId = ''): Promise<{ link: string; error: string; connected: boolean }> {
  const saved = await account()
  if (!saved) return { link: '', error: 'compte non relié', connected: false }
  const a = await renew(saved)
  let c = await container(a, threadsText(html, !!fileId), fileId ? await photoLink(fileId) : '')
  if (!c.id && fileId && !c.expired) {
    console.error('threads: photo refusee, texte seul', c.error)
    c = await container(a, threadsText(html, false), '')
  }
  if (!c.id) return { link: '', error: c.expired ? 'jeton expiré, refais /threads avec un nouveau jeton' : c.error, connected: true }
  // Une seule tentative : la relancer pourrait publier deux fois.
  const p = await call('v1.0/' + a.id + '/threads_publish', { creation_id: c.id, access_token: a.token }, 'POST')
  if (!p.data?.id) return { link: '', error: p.error, connected: true }
  const m = await call('v1.0/' + p.data.id, { fields: 'permalink', access_token: a.token })
  return { link: String(m.data?.permalink || 'https://www.threads.net/@' + a.username), error: '', connected: true }
}

// asked : demande par le owner (bouton) -> envoi immediat, il recoit le resultat.
// Sinon : file d'attente, publication 5 a 40 min plus tard (table threads_queue).
export async function queueThreads(fr: string, fileId = '', asked = false): Promise<boolean> {
  const body = { fr, fileId, asked }
  return !!await (asked
    ? db('rpc/call_fn', { method: 'POST', body: JSON.stringify({ p_fn: 'threads', p_body: body }) })
    : db('threads_queue', { method: 'POST', body: JSON.stringify({ body }) }))
}
