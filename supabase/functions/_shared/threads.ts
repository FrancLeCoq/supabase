// ================================================================
//  _shared/threads.ts — publication sur Threads, en francais. La fonction "threads" l'appelle : Meta demande d'attendre le
//  traitement de la photo avant de publier.
// ================================================================
import { stripTags } from './ai.ts'
import { accessError, DAY, dayLine, erase, isClip, loadAccount, meta, NOTHING, photoLink, type Recent, type Result, rights, saveAccount } from './social.ts'

export const API = 'https://graph.threads.net/'
export const MAX = 500
const RENEW_MS = 7 * 86400000

export interface Account { token: string; id: string; username: string; renewed_at: string; blocked?: boolean }   // blocked : acces refuse par Meta, deja signale
const call = (path: string, params: Record<string, string>, method = 'GET') => meta(API + path, params, method)

// -- Compte -----------------------------------------------------
export const account = (): Promise<Account | null> => loadAccount('threads')
const save = (a: Account) => saveAccount('threads', a)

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
  if (ends && ends * 1000 - Date.now() < 2 * 86400000) return no('ce jeton expire dans moins de 2 jours. Renvoie-le suivi de la clé secrète de l\'application Threads, dans le même message : je l\'échangerai contre un jeton de 60 jours')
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

// -- Publication ------------------------------------------------
async function container(a: Account, text: string, media: string, video = false, ai = false): Promise<{ id: string; error: string; expired: boolean }> {
  const r = await call('v1.0/' + a.id + '/threads', { media_type: video ? 'VIDEO' : media ? 'IMAGE' : 'TEXT', ...(text ? { text } : {}), ...(media ? { [video ? 'video_url' : 'image_url']: media } : {}), ...(ai ? { is_made_with_ai: 'true' } : {}), access_token: a.token }, 'POST')
  if (!r.data?.id) return { id: '', error: r.error, expired: r.expired }
  const id = String(r.data.id)
  for (let i = 0; i < (video ? 23 : 15); i++) {
    await new Promise((ok) => setTimeout(ok, i ? 5000 : 3000))
    const s = await call('v1.0/' + id, { fields: 'status,error_message', access_token: a.token })
    const status = String(s.data?.status || '')
    if (status === 'FINISHED') return { id, error: '', expired: false }
    if (status === 'ERROR' || status === 'EXPIRED') return { id: '', error: String(s.data.error_message || status), expired: false }
  }
  return { id: '', error: 'traitement trop long', expired: false }
}
export async function publish(html: string, fileId = '', ai = false): Promise<Result> {
  const saved = await account()
  if (!saved) return { link: '', error: 'compte non relié, tape /reseaux', connected: false }
  const a = await renew(saved)
  const clip = isClip(fileId)
  let c = await container(a, threadsText(html, !!fileId), fileId ? await photoLink(fileId) : '', clip, ai)
  if (!c.id && fileId && !clip && html && !c.expired) {
    console.error('threads: photo refusee, texte seul', c.error)
    c = await container(a, threadsText(html, false), '')
  }
  // Acces refuse : une seule alerte pour les actus automatiques, jusqu'au retour a la normale.
  if (!c.id && c.expired && !a.blocked) await save({ ...a, blocked: true })
  if (!c.id) return { link: '', error: c.expired ? accessError(c.error, 'threads.com') : c.error, connected: !(c.expired && a.blocked) }
  if (a.blocked) await save({ ...a, blocked: false })
  // Une seule tentative : la relancer pourrait publier deux fois.
  const p = await call('v1.0/' + a.id + '/threads_publish', { creation_id: c.id, access_token: a.token }, 'POST')
  if (!p.data?.id) return { link: '', error: p.error, connected: true }
  const m = await call('v1.0/' + p.data.id, { fields: 'permalink', access_token: a.token })
  return { link: String(m.data?.permalink || 'https://www.threads.net/@' + a.username), error: '', connected: true, ...(ai ? { ai: 'ok' } : {}) }
}

// -- /delete ----------------------------------------------------
export async function recentThreads(since: number): Promise<Recent> {
  const a = await account()
  if (!a) return NOTHING
  const [r, can] = await Promise.all([call('v1.0/' + a.id + '/threads', { fields: 'id,text,timestamp,permalink', since: String(Math.floor(since / 1000)), limit: '100', access_token: a.token }), rights(API + 'v1.0/', a.token, 'threads_delete')])
  return { posts: (r.data?.data || []).map((p: any) => ({ id: String(p.id), text: String(p.text || ''), at: p.timestamp, link: String(p.permalink || '') })), error: r.error, expired: r.expired, ...can }
}
export const threadsReport = async (): Promise<string[]> => await account() ? dayLine('Threads', 'threads.com', await recentThreads(DAY())) : []
export const removeThread = async (id: string): Promise<string> => { const a = await account(); return a ? erase(API + 'v1.0/' + id, a.token) : 'compte non relié' }
